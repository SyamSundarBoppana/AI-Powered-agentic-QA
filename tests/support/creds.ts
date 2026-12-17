import dotenv from 'dotenv';
dotenv.config({ quiet: true });

/** Test-user credentials come from the environment (see .env.example); never hard-code real secrets. */
export const creds = {
  admin: { username: process.env.TARGET_USER || 'admin', password: process.env.TARGET_PASSWORD || 'admin123' },
  teacher: { username: process.env.TEACHER_USER || 'teacher', password: process.env.TEACHER_PASSWORD || 'teacher123' },
};
export type Role = keyof typeof creds;
