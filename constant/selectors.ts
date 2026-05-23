import { Page, Locator } from '@playwright/test';
import path from 'node:path';
import { domainToASCII } from 'node:url';

export class FormInputPage {
    readonly page:  Page;
    readonly inputfirstname:    Locator;
    readonly inputlastname: Locator;
    readonly inputemail: Locator;
    readonly inputphonenumber: Locator;
    readonly inputdob: Locator;
    readonly inputsubject: Locator;
    readonly inputaddress: Locator;
    readonly inputstate: Locator;
    readonly inputcity: Locator;

    readonly checksports: Locator;
    readonly checkreading: Locator;
    readonly checkmusic: Locator;
    
    readonly radiomale: Locator;
    readonly radiofemale: Locator;
    readonly radioother: Locator;
    
    readonly btnuploadpicture: Locator;
    readonly btnSubmit: Locator;

    // lokator baru untuk Modal
    readonly modalContainer: Locator;
    readonly txtModalName: Locator;
    readonly txtModalEmail: Locator;
    readonly txtModalGender: Locator;
    readonly txtModalPhoneNumber: Locator;
    readonly txtModalDOB: Locator;
    readonly txtModalSubject: Locator;
    readonly txtModalHobies: Locator;
    readonly txtModalPicture: Locator;
    readonly txtModalAddress: Locator;
    readonly txtModalStatenCity: Locator;

    constructor(page: Page) {
        this.page = page;
        this.inputfirstname = page.locator('#firstName');
        this.inputlastname = page.locator('#lastName');
        this.inputemail = page.locator('#userEmail');
        this.radiomale = page.locator('#gender-radio-1');
        this.radiofemale = page.locator('#gender-radio-2');
        this.radioother = page.locator('#gender-radio-3');
        this.inputphonenumber = page.locator('#userNumber');
        this.btnSubmit = page.locator('#submit'); 
        this.inputdob = page.locator('#dateOfBirthInput');
        this.inputsubject = page.locator('#subjectsInput');
        this.checksports = page.locator('#hobbies-checkbox-1');
        this.checkreading = page.locator('#hobbies-checkbox-2');
        this.checkmusic = page.locator('#hobbies-checkbox-3');
        this.btnuploadpicture = page.locator('#uploadPicture');
        this.inputaddress = page.locator('#currentAddress');
        this.inputstate = page.locator('#react-select-3-input');
        this.inputcity  = page.locator('#react-select-4-input');
     
        this.modalContainer = page.locator('.modal-content'); 
        this.txtModalName = page.locator('.table-responsive tbody tr:nth-child(1) td:nth-child(2)'); // Baris nama
        this.txtModalEmail = page.locator('.table-responsive tbody tr:nth-child(2) td:nth-child(2)'); // Baris email
        this.txtModalGender = page.locator('.table-responsive tbody tr:nth-child(3) td:nth-child(2)');
        this.txtModalPhoneNumber = page.locator('.table-responsive tbody tr:nth-child(4) td:nth-child(2)');
        this.txtModalDOB = page.locator('.table-responsive tbody tr:nth-child(5) td:nth-child(2)');
        this.txtModalSubject = page.locator('.table-responsive tbody tr:nth-child(6) td:nth-child(2)');
        this.txtModalHobies = page.locator('.table-responsive tbody tr:nth-child(7) td:nth-child(2)');
        this.txtModalPicture = page.locator('.table-responsive tbody tr:nth-child(8) td:nth-child(2)');
        this.txtModalAddress = page.locator('.table-responsive tbody tr:nth-child(9) td:nth-child(2)');
        this.txtModalStatenCity = page.locator('.table-responsive tbody tr:nth-child(10) td:nth-child(2)');
    }

    async fillCompleteForm(data: {
        firstName: string,
        lastName: string,
        email: string,
        gender: 'Male' | 'Female' | 'Other',
        phone: string
    }) {
        // 1. Isi data teks
        await this.inputfirstname.fill(data.firstName);
        await this.page.waitForTimeout(2000);

        await this.inputlastname.fill(data.lastName);
        await this.page.waitForTimeout(2000);

        await this.inputemail.fill(data.email);
        await this.page.waitForTimeout(2000);

        // 2. Pilih gender (menggunakan force: true karena trik CSS hidden pada input radio)
        if (data.gender === 'Male') {
            await this.radiomale.check({ force: true });
        } else if (data.gender === 'Female') {
            await this.radiofemale.check({ force: true });
        } else if (data.gender === 'Other') {
            await this.radioother.check({ force: true });
        } else {
            console.log('Gender dikosongkan, skip pemilihan radio button.');
        }
        await this.page.waitForTimeout(2000);

        await this.inputphonenumber.fill(data.phone);
        await this.page.waitForTimeout(2000);
    }

    async selectDateOfBirth(dateString: string) {
        await this.inputdob.click();
        await this.inputdob.press('Control+A');
        await this.inputdob.fill(dateString);
        await this.inputdob.press('Enter');
        await this.page.waitForTimeout(3000); 
    }

    async selectSubject(subjectString: string) {
        await this.inputsubject.click();
        await this.inputsubject.fill(subjectString);
        await this.inputsubject.press('Enter');
        await this.page.waitForTimeout(3000); 
    }

    async selectHobby(hobbiesString: string) {
        // 1. Memisahkan teks berdasarkan koma, lalu dibersihkan dari spasi kosong
        const hobbiesArray = hobbiesString.split(',').map(hobby => hobby.toLowerCase().trim());

        // 2. Lakukan perulangan untuk mengecek setiap hobi yang diminta
        for (const hobby of hobbiesArray) {
            if (hobby === 'sports') {
                await this.checksports.click();
            } else if (hobby === 'reading') {
                await this.checkreading.click();
            } else if (hobby === 'music') {
                await this.checkmusic.click();
            }
        }
        
        // Jeda 3 detik di akhir biar kelihatan semua hobi yang terpilih sudah tercentang
        await this.page.waitForTimeout(3000);
    }

    async uploadPicture(fileName: string) {
        // Mencari file (misal 'sample.png') di root folder projek kamu
        const filePath = path.resolve(fileName);
        
        // Eksekusi upload file menggunakan locator yang sudah di-set di constructor
        await this.btnuploadpicture.setInputFiles(filePath);
        await this.page.waitForTimeout(3000);
    }
    
    async selectStateAndCity(stateName: string, cityName: string) {
    
        await this.inputstate.waitFor({ state: 'visible', timeout: 5000 });

        await this.inputstate.pressSequentially(stateName, {delay: 100});
        await this.page.waitForTimeout(500);
        await this.inputstate.press('Enter');

        await this.inputcity.waitFor({ state: 'visible', timeout: 5000 });

        await this.inputcity.click();
        await this.inputcity.pressSequentially(cityName, {delay: 100});
        await this.page.waitForTimeout(500);
        await this.inputcity.press('Enter');

        await this.page.waitForTimeout(2000);
    }

    async submitForm() {
        await this.btnSubmit.click();
        await this.page.waitForTimeout(3000);
    }

}