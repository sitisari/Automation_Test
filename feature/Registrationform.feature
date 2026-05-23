Feature: Registration new student

  Scenario: As a user I want to registration new student with mandatory field
    Given User on form registration
    When User registration with submit data : "Testing", "QA", "testing.qa@yopmail.com", "Female", "0812345678", "20 May 2000", "Jakarta"
    Then System will be show pop-up modal for confirmation the data : "Testing QA", "testing.qa@yopmail.com", "Female", "0812345678", "20 May,2000", "Jakarta"

Scenario: As a user I want to registration new student with all field 
    Given User on form registration
    When User regist with submit all data :
      | firstName | Testing                |
      | lastName  | QA                     |
      | email     | testing.qa@yopmail.com |
      | gender    | Female                 |
      | phone     | 0812345678             |
      | dob       | 20 May 2000            |
      | subject   | Computer               |
      | hobbies   | Reading, Music         |
      | picture   | image4.png             |
      | address   | Jakarta                |
      | state     | NCR                    |
      | city      | Delhi                  |
    Then System will be show pop-up modal for confirmation all data : 
      | fullname  | Testing QA             |
      | email     | testing.qa@yopmail.com |
      | gender    | Female                 |
      | phone     | 0812345678             |
      | dob       | 20 May,2000            |
      | subject   | Computer Science       |
      | hobbies   | Reading, Music         |
      | picture   | image4.png             |
      | address   | Jakarta                |
      | state     | NCR                    |
      | city      | Delhi                  |

    
Scenario: As a user I want to check validation field 
    Given User on form registration
    When User regist with not fill mandatory field : "Testing", "", "test.com", "", "20 May 2000"
    And user fill phone number less than 10 char : "123456789"
    Then System will be show error on field 