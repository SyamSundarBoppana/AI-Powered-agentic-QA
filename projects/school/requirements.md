# School Onboarding Portal – Requirements

## R1 Authentication
- Users sign in with a username and password.
- Invalid credentials show a clear error and do not sign the user in.
- Unauthenticated API calls are rejected with 401.

## R2 Schools list
- A signed-in user sees a list of onboarded schools with name, city and student count.

## R3 Add school (admin only)
- An admin can add a school with name, city and contact email; all three are required.
- A school name must be unique; duplicates are rejected with a clear message.
- Non-admin users (teachers) cannot onboard schools: they receive 403.
- After a school is created, the admin continues to the student upload step.

## R4 Upload students (admin only)
- An admin uploads a CSV with columns student_id, name, grade, guardian_email.
- Missing columns are rejected and the missing column names are listed.
- Duplicate student IDs are rejected and the duplicates are listed.
- Only .csv files up to 1MB are accepted; other files get a clear rejection message.

## R5 Student search and export
- Staff can search students by name or ID across schools and export the results as a report.
