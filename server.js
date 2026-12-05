require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const mssql = require('mssql');
const { Pool: PgPool } = require('pg');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(__dirname));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/stock', (req, res) => {
  res.sendFile(path.join(__dirname, 'stock.html'));
});

const e = process.env;

function getEnvValue(prefix, key) {
  return e[`${prefix}_${key}_SHORT`] ?? e[`${prefix}_${key}`];
}

const ENVS = {
  dev: {
    prefix: 'DEV',
    xenditKey: e.DEV_XENDIT_KEY,
    xenditKeyShort: e.DEV_XENDIT_KEY_SHORT || e.DEV_XENDIT_KEY,
  },
  staging: {
    prefix: 'STG',
    xenditKey: e.STG_XENDIT_KEY,
    xenditKeyShort: e.STG_XENDIT_KEY_SHORT || e.STG_XENDIT_KEY,
  },
};

const mysqlPools = {};
const pgPools = {};
const sqlPools = {};
const stockPool = new PgPool({
  host: e.SQL_HOST,
  port: Number(e.SQL_PORT || 5432),
  user: e.SQL_USERNAME,
  password: e.SQL_PASSWORD,
  database: e.SQL_DATABASE,
  max: 5,
  idleTimeoutMillis: 20000,
  connectionTimeoutMillis: 15000,
  ssl: (e.SQL_SSL || '').toLowerCase() === 'true' ? { rejectUnauthorized: false } : false,
});

function getMysqlPool(env) {
  const targetEnv = env || 'dev';
  const p = ENVS[targetEnv].prefix;
  const key = `${targetEnv}:short`;

  if (!mysqlPools[key]) {
    mysqlPools[key] = mysql.createPool({
      host: getEnvValue(p, 'DB_HOST'),
      port: Number(getEnvValue(p, 'DB_PORT') || 3306),
      user: getEnvValue(p, 'DB_USER'),
      password: getEnvValue(p, 'DB_PASS'),
      database: getEnvValue(p, 'DB_NAME'),
      waitForConnections: true,
      connectionLimit: 3,
      queueLimit: 0,
      connectTimeout: 15000,
    });
  }

  return mysqlPools[key];
}

async function getSqlPool(env) {
  const targetEnv = env || 'dev';
  const p = ENVS[targetEnv].prefix;
  const key = `${targetEnv}:sql`;

  if (!sqlPools[key]) {
    const pool = new mssql.ConnectionPool({
      user: getEnvValue(p, 'DB_USER'),
      password: getEnvValue(p, 'DB_PASS'),
      server: getEnvValue(p, 'DB_HOST'),
      database: getEnvValue(p, 'DB_NAME'),
      port: Number(getEnvValue(p, 'DB_PORT') || 1433),
      options: {
        encrypt: true,
        trustServerCertificate: true,
      },
      pool: {
        max: 3,
        min: 0,
        idleTimeoutMillis: 20000,
      },
    });

    sqlPools[key] = pool;
    await pool.connect();
  }

  if (!sqlPools[key].connected) {
    await sqlPools[key].connect();
  }

  return sqlPools[key];
}

function getPgPool(env) {
  const targetEnv = env || 'dev';
  const p = ENVS[targetEnv].prefix;
  const key = `${targetEnv}:long`;

  if (!pgPools[key]) {
    const ssl = (e[`${p}_DB_SSL`] || '').toLowerCase() === 'true'
      ? { rejectUnauthorized: false }
      : false;

    pgPools[key] = new PgPool({
      host: e[`${p}_DB_HOST`],
      port: Number(e[`${p}_DB_PORT`] || 5432),
      user: e[`${p}_DB_USER`],
      password: e[`${p}_DB_PASS`],
      database: e[`${p}_DB_NAME`],
      max: 3,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 15000,
      ssl,
    });
  }

  return pgPools[key];
}

const orderPool = {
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
    const server = e.ORDER_SQL_HOST || e.SQL_HOST_TTG || e.SQL_HOST;
    const database = e.ORDER_SQL_DATABASE || e.SQL_DATABASE_TTG || e.SQL_DATABASE;
    const user = e.ORDER_SQL_USERNAME || e.SQL_USERNAME_TTG || e.SQL_USERNAME;
    const password = e.ORDER_SQL_PASSWORD || e.SQL_PASSWORD_TTG || e.SQL_PASSWORD;
    const port = Number(e.ORDER_SQL_PORT || e.SQL_PORT_TTG || e.SQL_PORT || 5432);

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
      ssl: (e.ORDER_SQL_SSL || e.SQL_SSL || '').toLowerCase() === 'true'
        ? { rejectUnauthorized: false }
        : false,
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
    const { rows } = await pool.query(`
      SELECT r."reservationNumber" AS reservation_no
      FROM "Reservation" r
      INNER JOIN "ReservationDetail" rd ON r.id = rd."reservationId"
      WHERE rd."licensePlate" = $1
        AND r."statusId" IN ('RESID-002', 'RESID-004', 'RESID-005', 'RESID-006', 'RESID-009')
        AND rd."endDate" > CURRENT_DATE
      ORDER BY rd."endDate" DESC
      LIMIT 1
    `, [normalizedPlate]);

    const row = rows[0];
    return row?.reservation_no || null;
  } catch (err) {
    console.error('Reservation lookup failed:', err.message);
    return null;
  }
}

async function findStockByLicensePlate(licensePlate) {
  const plate = String(licensePlate || '').trim();
  if (!plate) return null;

  const normalizedPlate = plate.toUpperCase();

  try {
    const { rows } = await stockPool.query(`
      select
        mb."name" as brand,
        ms."name" as series,
        mt."name" as type,
        mwd."name" as wd,
        mt2."name" as transmission,
        mec."name" as engine,
        mf."name" as fuel,
        vg."year",
        vg."materialCodeMonth",
        vg.id as vgId,
        vg."isBasePrice",
        s."branchId",
        s.status,
        s."licensePlate",
        to_char(s."sapValidTo", 'YYYY-MM-DD') as "sapValidTo",
        s."deletedAt"
      from "VehicleGroup" vg
      join "MasterBrand" mb on vg."brandId" = mb.id
      join "MasterType" mt on vg."typeId" = mt.id
      join "MasterSeries" ms on vg."seriesId" = ms.id
      join "MasterTransmission" mt2 on vg."transmissionId" = mt2.id
      join "MasterEngineCapacity" mec on vg."engineCapacityId" = mec.id
      join "MasterFuel" mf on vg."fuelId" = mf.id
      join "MasterWheelDrive" mwd on vg."wheelDriveId" = mwd.id
      join "Stocks" s on s."vehicleGroupId" = vg.id
      where s."licensePlate" = $1
      limit 1
    `, [normalizedPlate]);
    const row = rows[0] || null;
    if (!row) return null;

    const reservationRelated = await findReservationRelatedByPlate(normalizedPlate);
    return { ...row, reservationRelated };
  } catch (err) {
    console.error('Stock lookup failed:', err.message);
    return null;
  }
}

function formatDateOnly(value) {
  if (!value) return null;
  const text = String(value).trim();
  if (!text) return null;
  return text.split('T')[0].split(' ')[0];
}

function normalizeStockRecord(row) {
  if (!row) return null;

  const statusLabel = row.deletedAt ? 'Soft Deleted' : 'Active';
  const rawStatus = row.status;
  const stockStatus = rawStatus === true || rawStatus === 'true' || rawStatus === 1
    ? 'Publish'
    : rawStatus === false || rawStatus === 'false' || rawStatus === 0
      ? 'Draft'
      : 'Draft';
  const title = [row.brand, row.series, row.type].filter(Boolean).join(' ');
  const validDate = formatDateOnly(row.sapValidTo);

  return {
    brand: row.brand || null,
    series: row.series || null,
    type: row.type || null,
    wheelDrive: row.wd || null,
    transmission: row.transmission || null,
    engine: row.engine || null,
    fuel: row.fuel || null,
    year: row.year || null,
    materialCodeMonth: row.materialCodeMonth || null,
    materialCode: row.materialCodeMonth || 'N/A',
    isBasePrice: !!row.isBasePrice,
    branchId: row.branchId || null,
    stockStatus,
    licensePlate: row.licensePlate || null,
    sapValidTo: validDate,
    deletedAt: row.deletedAt || null,
    softDeleted: !!row.deletedAt,
    statusLabel,
    vehicleTitle: `${title} | ${row.year || ''} | ${row.engine || ''} | ${row.fuel || ''}`.replace(/\s+/g, ' ').trim(),
    reservationRelated: row.reservationRelated || null,
  };
}

app.get('/api/stock/check', async (req, res) => {
  try {
    const { licensePlate } = req.query;
    if (!licensePlate) {
      return res.status(400).json({ error: 'Nomor polisi wajib diisi' });
    }

    const row = await findStockByLicensePlate(licensePlate);
    if (!row) {
      return res.status(404).json({ error: 'Data kendaraan tidak ditemukan' });
    }

    const normalized = normalizeStockRecord(row);
    return res.json({
      ok: true,
      plate: normalized.licensePlate,
      vehicle: normalized,
      rows: {
        softDeleted: {
          label: 'Soft Deleted',
          value: normalized.softDeleted ? 'Data Exist' : 'No Data',
          success: normalized.softDeleted,
        },
        catalogueStatus: {
          label: 'Catalogue Status',
          value: 'Publish',
          success: true,
        },
        stockStatus: {
          label: 'Stock Status',
          value: normalized.stockStatus || 'Draft',
          success: normalized.stockStatus === 'Publish',
        },
        materialCode: {
          label: 'Material Code',
          value: normalized.materialCodeMonth || 'N/A',
          success: true,
        },
        validDate: {
          label: 'Valid Date',
          value: normalized.sapValidTo || '-',
          success: !!normalized.sapValidTo,
        },
        basePriceConfig: {
          label: 'Base Price Config',
          value: normalized.isBasePrice ? 'Price Already Set' : 'Not Set',
          success: !!normalized.isBasePrice,
        },
        reservationRelated: {
          label: 'Reservation Related',
          value: normalized.reservationRelated || '-',
          success: !normalized.reservationRelated,
        },
      },
    });
  } catch (err) {
    console.error('[SIMULATE] Endpoint error:', err);
    res.status(500).json({ error: err.message });
  }
});

function getXenditKey(env, term) {
  const targetEnv = env || 'dev';
  const targetTerm = term || 'longterm';
  if (targetTerm === 'shortterm') return undefined;
  return ENVS[targetEnv].xenditKey;
}

function getXenditAuthHeader(env, term) {
  const targetTerm = String(term || 'longterm').toLowerCase();

  if (targetTerm === 'shortterm') {
    return e.SHORT_TERM_XENDIT_AUTH || 'Basic eG5kX2RldmVsb3BtZW50X3habDFoaktVbzVCWWpmdXRONUx2Y3p4V1pvWEJNN2pwMVRNNnZaR3ZDd0dVbmwwajlzRGJPS2RUZnBMNVQ6';
  }

  if (targetTerm === 'bus') {
    return e.BUS_XENDIT_AUTH || 'Basic eG5kX2RldmVsb3BtZW50X3RJTFBCR0FkSHM5MkZLZG11b01Ta2RsVkFHc012bnlYS3BOc3BUTFRydE4wN1ZXVHdoZDN3eFgxN3ZYT1c6';
  }

  const xKey = getXenditKey(env, term);
  if (!xKey) return undefined;
  return `Basic ${Buffer.from(`${xKey}:`).toString('base64')}`;
}

function quoteIdent(value) {
  return `"${String(value || '').replace(/\"/g, '""')}"`;
}

async function findLongTermPayment(env, keyword) {
  const T = e.PAY_TABLE;
  const invoiceColumn = e.COL_INVOICE || 'invoiceCode';
  const vaColumn = e.COL_VA;

  if (!T || !vaColumn || !e.COL_XENDIT_ID || !e.COL_AMOUNT) {
    throw new Error('PAY_TABLE / COL_VA / COL_XENDIT_ID / COL_AMOUNT belum lengkap di .env');
  }

  const safeKeyword = String(keyword).trim();
  const sqlQuery = `SELECT ${quoteIdent(e.COL_XENDIT_ID)} AS xendit_id,
                     ${quoteIdent(e.COL_AMOUNT)} AS amount,
                     ${quoteIdent(invoiceColumn)} AS invoice_code,
                     ${quoteIdent(vaColumn)} AS va_number
               FROM ${quoteIdent(T)}
               WHERE ${quoteIdent(vaColumn)} = '${safeKeyword.replace(/'/g, "''")}'
               LIMIT 1`;

  const { rows } = await getPgPool(env).query(sqlQuery);
  return rows[0] || null;
}

async function findShortTermPayment(env, keyword) {
  const safeKeyword = String(keyword).trim();
  const pool = await getSqlPool(env);

  const result = await pool.request()
    .input('keyword', mssql.NVarChar, `%${safeKeyword}%`)
    .query(`
      SELECT TOP 1
        paymentRequestId AS xendit_id,
        amountDue AS amount,
        metadata,
        actions,
        status,
        createdAt
      FROM v2.InvoiceTransaction
      WHERE status IN ('ACTIVE', 'REQUIRES_ACTION', 'ACCEPTING_PAYMENTS')
        AND (
          actions LIKE @keyword
          OR metadata LIKE @keyword
          OR actions LIKE '%No VA%'
        )
      ORDER BY createdAt DESC
    `);

  const row = result.recordset?.[0];
  if (!row) return null;

  const metadata = row.metadata ?? {};
  const actionsText = typeof row.actions === 'string' ? row.actions : '';
  const referenceId = typeof metadata === 'string'
    ? metadata
    : (metadata.referenceId ?? metadata.reference_id ?? (actionsText || safeKeyword));

  return {
    xendit_id: row.xendit_id ?? row.paymentRequestId ?? null,
    amount: row.amount ?? row.amountDue ?? null,
    invoice_code: referenceId,
    va_number: safeKeyword,
    reservation_no: safeKeyword,
    data: row,
  };
}

async function findPayment(env, term, keyword) {
  const targetEnv = env || 'dev';
  const targetTerm = String(term || 'longterm').toLowerCase();
  if (['shortterm', 'bus'].includes(targetTerm)) return findShortTermPayment(targetEnv, keyword);
  return findLongTermPayment(targetEnv, keyword);
}

app.get('/api/lookup', async (req, res) => {
  try {
    const { env, term, keyword } = req.query;
    if (!keyword) return res.status(400).json({ error: 'Keyword wajib diisi' });
    const data = await findPayment(env, term, keyword.trim());
    if (!data) return res.status(404).json({ error: 'Data tidak ditemukan di database' });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function getXenditPaymentRequest(env, term, xenditId) {
  const targetTerm = term || 'longterm';
  const authHeader = getXenditAuthHeader(env, targetTerm);

  if (!xenditId) return null;
  if (!authHeader) return null;

  const url = `https://api.xendit.co/v3/payment_requests/${encodeURIComponent(xenditId)}`;
  const r = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'api-version': '2024-11-11',
      Authorization: authHeader,
    },
  });

  if (!r.ok) {
    const text = await r.text().catch(() => '');
    return { ok: false, status: r.status, message: text || 'Failed to fetch payment request detail' };
  }

  return { ok: true, ...(await r.json()) };
}

app.post('/api/simulate', async (req, res) => {
  try {
    const { env, term, keyword } = req.body;
    if (!keyword) return res.status(400).json({ error: 'Keyword wajib diisi' });

    const targetEnv = env || 'dev';
    const targetTerm = term || 'longterm';
    const data = await findPayment(targetEnv, targetTerm, keyword.trim());
    if (!data) return res.status(404).json({ error: 'Data tidak ditemukan di database' });

    const xenditId = data.xendit_id;
    console.log('[SIMULATE] Request:', { env: targetEnv, term: targetTerm, keyword, xenditId });

    if (!e.XENDIT_SIMULATE_URL) {
      return res.status(500).json({ error: 'XENDIT_SIMULATE_URL belum diatur di .env' });
    }

    const url = e.XENDIT_SIMULATE_URL.replace('{id}', encodeURIComponent(xenditId));
    const authHeader = getXenditAuthHeader(targetEnv, targetTerm);
    const headers = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'api-version': '2024-11-11',
    };

    if (authHeader) {
      headers.Authorization = authHeader;
    }

    const body = { amount: Number(data.amount) };

    const r = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    const xenditResponse = await r.json().catch(() => ({}));

    console.log('[SIMULATE] Xendit response:', { httpStatus: r.status, ok: r.ok, response: xenditResponse });

    let billingStatus = null;
    let billingCheckAttempts = 0;

    const xenditResponseText = JSON.stringify(xenditResponse).toLowerCase();
    const simulatedPaymentProcessed = xenditResponseText.includes('simulated payment')
      && xenditResponseText.includes('being processed');
    const isShortTerm = ['shortterm', 'bus'].includes(String(targetTerm).toLowerCase());

    if (r.ok && isShortTerm && !simulatedPaymentProcessed) {
      const billingResult = await waitForShortTermBillingStatus(targetEnv, xenditId);
      billingStatus = billingResult.status;
      billingCheckAttempts = billingResult.attempt;
      console.log('[SIMULATE] Billing status:', { xenditId, status: billingStatus, attempts: billingCheckAttempts });
    }

    const billingSuccess = !isShortTerm || simulatedPaymentProcessed || ['ACTIVE', 'ACCEPTING_PAYMENTS'].includes(String(billingStatus || '').toUpperCase());

    if (!r.ok && !simulatedPaymentProcessed) {
      return res.status(r.status || 400).json({
        error: 'Status billing tidak mendukung simulasi pada saat ini.',
        xenditResponse,
        billingStatus,
      });
    }

    if (!billingSuccess) {
      return res.status(400).json({
        error: 'Status billing belum berubah menjadi ACTIVE atau ACCEPTING_PAYMENTS.',
        xenditResponse,
        billingStatus,
      });
    }

    if (simulatedPaymentProcessed) {
      return res.status(200).json({
        ok: true,
        processed: true,
        message: 'Simulasi payment diterima dan sedang diproses.',
        data: xenditResponse,
        billingStatus: null,
        billingCheckAttempts: 0,
      });
    }

    res.json({
      ok: true,
      message: 'Simulasi berhasil',
      data: xenditResponse,
      billingStatus,
      billingCheckAttempts,
    });
  } catch (err) {
    console.error('[SIMULATE] Endpoint error:', err);
    res.status(500).json({ error: err.message });
  }
});

async function waitForShortTermBillingStatus(env, xenditId, maxAttempts = 10, interval = 2000) {
  let attempts = 0;
  let lastStatus = null;
  const pool = await getSqlPool(env);

  while (attempts < maxAttempts) {
    attempts += 1;

    try {
      const columns = await pool.request().query(`
        SELECT TABLE_NAME, COLUMN_NAME
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = 'v2'
          AND TABLE_NAME IN ('Invoice', 'InvoiceTransaction')
      `);

      const invoiceColumns = columns.recordset
        .filter((column) => column.TABLE_NAME === 'Invoice')
        .map((column) => column.COLUMN_NAME);
      const transactionColumns = columns.recordset
        .filter((column) => column.TABLE_NAME === 'InvoiceTransaction')
        .map((column) => column.COLUMN_NAME);

      if (invoiceColumns.includes('status')) {
        const idCandidates = [
          'paymentRequestId', 'payment_request_id', 'xenditId', 'xendit_id',
          'externalId', 'external_id', 'invoiceId', 'invoice_id', 'id'
        ];
        const invoiceIdColumn = idCandidates.find((column) => invoiceColumns.includes(column));

        if (invoiceIdColumn) {
          const result = await pool.request()
            .input('xenditId', mssql.NVarChar, xenditId)
            .query(`
              SELECT TOP 1 [status]
              FROM [v2].[Invoice]
              WHERE [${invoiceIdColumn}] = @xenditId
              ORDER BY 1 DESC
            `);
          lastStatus = result.recordset?.[0]?.status || null;
        }

        if (!lastStatus) {
          const invoiceKey = ['id', 'invoiceId', 'invoice_id'].find((column) => invoiceColumns.includes(column));
          const transactionKey = ['invoiceId', 'invoice_id'].find((column) => transactionColumns.includes(column));

          if (invoiceKey && transactionKey && transactionColumns.includes('paymentRequestId')) {
            const result = await pool.request()
              .input('xenditId', mssql.NVarChar, xenditId)
              .query(`
                SELECT TOP 1 i.[status]
                FROM [v2].[Invoice] i
                INNER JOIN [v2].[InvoiceTransaction] it
                  ON i.[${invoiceKey}] = it.[${transactionKey}]
                WHERE it.[paymentRequestId] = @xenditId
              `);
            lastStatus = result.recordset?.[0]?.status || null;
          }
        }
      }

      console.log('[waitForShortTermBillingStatus] Attempt:', attempts, 'Status:', lastStatus);

      if (['ACTIVE', 'ACCEPTING_PAYMENTS'].includes(String(lastStatus || '').toUpperCase())) {
        return { status: lastStatus, attempt: attempts };
      }
    } catch (err) {
      console.error('[waitForShortTermBillingStatus] DB error:', err.message);
      lastStatus = null;
    }

    if (attempts < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, interval));
    }
  }

  return { status: lastStatus, attempt: attempts };
}

const PORT = e.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});









