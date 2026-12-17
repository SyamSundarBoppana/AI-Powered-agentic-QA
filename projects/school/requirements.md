# School Onboarding Portal – Requirements

The School Onboarding Portal lets school administrators register schools and bring their students into the system. Teachers can look at what has been onboarded but cannot change it.

## R1 Login
- Staff sign in with a username and password. Two kinds of users exist: administrators and teachers.
- If the username or password is wrong, the person stays on the login page and sees the message "Invalid username or password".
- A signed-in user can sign out from a Logout link in the page header.
- Pages and data are only available to signed-in users; anyone else is sent to the login page, and data requests are refused as "not logged in".

## R2 Dashboard
- After signing in, the user lands on a dashboard with a welcome message.
- The dashboard shows how many schools and how many students are onboarded in total.
- The dashboard links to the Schools list and, for administrators, to Add School.

## R3 Schools list
- A signed-in user can see a table of all schools with name, city, board, number of students and the date the school was created.
- The system starts with one school, "Greenwood High" in Chennai (CBSE board) with 3 students.

## R4 Add school (administrators only)
- An administrator can add a school by entering a name, city, board (CBSE, ICSE or State), a contact email and, optionally, a phone number.
- Name, city, board and contact email are required. The contact email must be a valid email address. If given, the phone number must be exactly 10 digits.
- Each problem is explained next to the field it belongs to, and nothing is saved while there are problems.
- School names must be unique. Adding a school whose name already exists is refused with the message "A school with this name already exists".
- When the school is saved, the administrator is taken straight to the student upload page for that school.

## R5 Upload students (administrators only)
- An administrator uploads a CSV file of students for a school. The file must have the columns student_id, first_name, last_name, grade and dob.
- If columns are missing, nothing is imported and the message names the missing columns, for example "Missing columns: grade, dob".
- A student ID that appears more than once, or already exists in the school, is rejected. The rejected rows are listed with the reason, and all other valid rows are still imported.
- Only CSV files up to 1 MB are accepted. Any other file, or a file that is too large, is refused with "Please upload a CSV file under 1 MB".
- After an upload the administrator sees a summary such as "Imported 8 students, rejected 2".

## R6 School detail
- Clicking a school opens a page with the school's details (city, board, contact email, phone, created date), a table of its students and a line "Total students: N" that matches the number of students in the school.

## R7 Access control
- Teachers can view the dashboard, the Schools list and school details, but cannot add schools or upload students.
- If a teacher opens the Add School page or the student upload page, they see "Access denied" and nothing can be changed.
- Requests from teachers to add a school or upload students are refused as forbidden.
