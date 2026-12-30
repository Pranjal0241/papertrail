// Runs before every test file. Point Prisma at the throwaway test database
// and pin "today" so tests do not depend on the machine or the shell.
process.env.DATABASE_URL = "file:./test-integration.db";
process.env.APP_TODAY = "2027-01-11";
