import { Given, When, Then } from '@cucumber/cucumber';
import { FormInputPage } from '../constant/selectors.ts';
import { PlaywrightWorld } from '../steps/world.ts';
import { expect } from '@playwright/test';

Given('User on form registration', async function (this: PlaywrightWorld) {
    await this.page.goto('https://demoqa.com/automation-practice-form',{
    waitUntil: 'domcontentloaded',
    timeout: 60000
    });
    
});

When('User registration with submit data : {string}, {string}, {string}, {string}, {string}, {string}, {string}', 
    {timeout: 30000},
    async function (
        this: PlaywrightWorld, 
        firstName: string, 
        lastName: string, 
        email: string,
        gender: 'Male' | 'Female' | 'Other',
        phone: string,
        dob: string,
        address: string
    ) {
        const formPage = new FormInputPage(this.page);
        await formPage.fillCompleteForm({
            firstName, 
            lastName, 
            email,
            gender,
            phone
    });
        await formPage.selectDateOfBirth(dob);

        await formPage.inputaddress.fill(address);
        await this.page.waitForTimeout(2000);

        await formPage.submitForm(); 
    }
);

// ASSERTION BARU: Mengecek kemunculan modal dan kesesuaian data
Then('System will be show pop-up modal for confirmation the data : {string}, {string}, {string}, {string}, {string}, {string}', 
    {timeout: 10000},
    async function (
        this: PlaywrightWorld, 
        fullname: string, 
        email: string,
        gender: string,
        phone: string,
        dob: string,
        address: string
    ) {
        const formPage = new FormInputPage(this.page);

        // 1. Pastikan pop-up modal muncul terlebih dahulu (menunggu max 5 detik)
        await expect(formPage.modalContainer).toBeVisible({ timeout: 10000 });

        // 2. Jalankan Assertion untuk memvalidasi akurasi data di dalam modal
        await expect(formPage.txtModalName).toHaveText(fullname);
        await expect(formPage.txtModalEmail).toHaveText(email);
        await expect(formPage.txtModalGender).toHaveText(gender);
        await expect(formPage.txtModalPhoneNumber).toHaveText(phone);
        await expect(formPage.txtModalDOB).toHaveText(dob);
        await expect(formPage.txtModalAddress).toHaveText(address);

    }
);

When('User regist with submit all data :', 
    {timeout: 70000},
    async function (
        this: PlaywrightWorld, dataTable) {
            const data = dataTable.rowsHash();
            const formPage = new FormInputPage(this.page);
            
            await formPage.fillCompleteForm({
                firstName: data.firstName, 
                lastName: data.lastName, 
                email: data.email,
                gender: data.gender,
                phone: data.phone
    });
        await formPage.selectDateOfBirth(data.dob);

        await formPage.selectSubject(data.subject);

        await formPage.selectHobby(data.hobbies);

        await formPage.uploadPicture(data.picture); 

        await formPage.inputaddress.fill(data.address);
        
        await formPage.selectStateAndCity(data.state, data.city);

        await formPage.submitForm(); 
    }
);

Then('System will be show pop-up modal for confirmation all data :', 
    {timeout: 10000},
    async function (
        this: PlaywrightWorld, dataTable) {
        const expectedData = dataTable.rowsHash();
        const formPage = new FormInputPage(this.page);
        const expectedStateCity = `${expectedData.state} ${expectedData.city}`;

        // 1. Pastikan pop-up modal muncul terlebih dahulu (menunggu max 5 detik)
        await expect(formPage.modalContainer).toBeVisible({ timeout: 10000 });

        // 2. Jalankan Assertion untuk memvalidasi akurasi data di dalam modal
        await expect(formPage.txtModalName).toHaveText(expectedData.fullname);
        await expect(formPage.txtModalEmail).toHaveText(expectedData.email);
        await expect(formPage.txtModalGender).toHaveText(expectedData.gender);
        await expect(formPage.txtModalPhoneNumber).toHaveText(expectedData.phone);
        await expect(formPage.txtModalDOB).toHaveText(expectedData.dob);
        await expect(formPage.txtModalSubject).toHaveText(expectedData.subject);
        await expect(formPage.txtModalHobies).toHaveText(expectedData.hobbies);
        await expect(formPage.txtModalPicture).toHaveText(expectedData.picture);
        await expect(formPage.txtModalAddress).toHaveText(expectedData.address);
        await expect(formPage.txtModalStatenCity).toHaveText(expectedStateCity);

    }

);

When('User regist with not fill mandatory field : {string}, {string}, {string}, {string}, {string}', 
    {timeout: 30000},
    async function (
        this: PlaywrightWorld, 
        firstName: string, 
        lastName: string, 
        email: string,
        gender: 'Male' | 'Female' | 'Other',
        dob: string
    ) {
        const formPage = new FormInputPage(this.page);
        await formPage.fillCompleteForm({
            firstName, 
            lastName, 
            email,
            gender,
            phone: ""
    });
        await formPage.selectDateOfBirth(dob);
}
);

When('user fill phone number less than 10 char : {string}',
    async function (this: PlaywrightWorld, shortphone: string) {
        const formPage = new FormInputPage(this.page);
        
        await formPage.inputphonenumber.fill(shortphone);
        await this.page.waitForTimeout(2000);

        await formPage.submitForm();
    }
);

Then('System will be show error on field', async function (this: PlaywrightWorld) {
    const formPage = new FormInputPage(this.page);
    const errorColor = 'rgb(220, 53, 69)'; // Warna merah khas DemoQA
    
    await expect(formPage.inputlastname).toHaveCSS('border-color', errorColor);
    await expect(formPage.inputemail).toHaveCSS('border-color', errorColor);
    await expect(formPage.radiofemale).toHaveCSS('border-color', errorColor);
    await expect(formPage.inputphonenumber).toHaveCSS('border-color', errorColor);
});