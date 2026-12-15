import {defineConfig} from 'prisma/config';
// Test runner and guarded migration wrapper supply DATABASE_URL explicitly. Local .env only fills missing vars.
try {process.loadEnvFile('.env');} catch(e) {if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
export default defineConfig({schema:'prisma/schema.prisma',migrations:{path:'prisma/migrations'},datasource:{url:process.env.DATABASE_URL??'postgresql://tutor_app:generate_only@127.0.0.1:1/tutor_test'}});
