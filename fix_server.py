from pathlib import Path

p = Path(r'c:\xampp\htdocs\QAHelper\server.js')
s = p.read_text(encoding='utf-8')
start = s.index("const orderPool = {")
end = s.index("async function findStockByLicensePlate")

replacement = """const orderPool = {
  pool: null,
  connecting: false,
};

async function getOrderDbPool() {
  if (orderPool.pool) return orderPool.pool;
  if (orderPool.connecting) {
    while (orderPool.connecting) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return orderPool.pool;
  }

  orderPool.connecting = true;
  try {
    const server = e.ORDER_SQL_HOST || e.SQL_HOST;
    const database = e.ORDER_SQL_DATABASE || e.SQL_DATABASE;
    const user = e.ORDER_SQL_USERNAME || e.SQL_USERNAME;
    const password = e.ORDER_SQL_PASSWORD || e.SQL_PASSWORD;
    const port = Number(e.ORDER_SQL_PORT || e.SQL_PORT || 5432);

    if (!server || !database || !user || !password) {
      return null;
    }

    const pool = new PgPool({
      host: server,
      port,
      user,
      password,
      database,
      max: 3,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 15000,
      ssl: (e.ORDER_SQL_SSL || e.SQL_SSL || '').toLowerCase() === 'true' ? { rejectUnauthorized: false } : false,
    });

    await pool.query('SELECT 1');
    orderPool.pool = pool;
    return pool;
  } catch (err) {
    console.error('Order DB connection failed:', err.message);
    return null;
  } finally {
    orderPool.connecting = false;
  }
}

async function findReservationRelatedByPlate(licensePlate) {
  const plate = String(licensePlate || '').trim();
  if (!plate) return null;

  const pool = await getOrderDbPool();
  if (!pool) return null;

  const normalizedPlate = plate.toUpperCase();

  try {
    const candidateQueries = [
      `SELECT r."reservationNumber" AS reservation_no FROM "Reservation" r INNER JOIN "ReservationDetail" rd ON r.id = rd."reservationId" WHERE rd."licensePlate" = $1 AND rd."endDate" > CURRENT_DATE ORDER BY rd."endDate" DESC LIMIT 1`,
      `SELECT r."reservationNumber" AS reservation_no FROM "Reservation" r INNER JOIN "ReservationDetail" rd ON r.id = rd."reservationId" WHERE rd."nopol" = $1 AND rd."endDate" > CURRENT_DATE ORDER BY rd."endDate" DESC LIMIT 1`,
      `SELECT r."reservationNumber" AS reservation_no FROM "Reservation" r INNER JOIN "ReservationDetail" rd ON r.id = rd."reservationId" WHERE rd."license_plate" = $1 AND rd."endDate" > CURRENT_DATE ORDER BY rd."endDate" DESC LIMIT 1`
    ];

    for (const query of candidateQueries) {
      const { rows } = await pool.query(query, [normalizedPlate]);
      if (rows && rows[0] && rows[0].reservation_no) {
        return rows[0].reservation_no;
      }
    }

    return null;
  } catch (err) {
    console.error('Reservation lookup failed:', err.message);
    return null;
  }
}

"""

p.write_text(s[:start] + replacement + s[end:], encoding='utf-8')
print('updated')
