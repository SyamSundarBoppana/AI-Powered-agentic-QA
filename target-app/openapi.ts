const err = (desc: string) => ({ description: desc, content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } });
const secured = [{ cookieAuth: [] }, { bearerAuth: [] }];

export const openapi = {
  openapi: '3.0.3',
  info: { title: 'School Onboarding API', version: '1.0.0', description: 'Demo target app for the agentic QA system. In-memory store, reset on restart.' },
  servers: [{ url: 'http://localhost:4000' }],
  components: {
    securitySchemes: {
      cookieAuth: { type: 'apiKey', in: 'cookie', name: 'sid' },
      bearerAuth: { type: 'http', scheme: 'bearer', description: 'Token returned by POST /api/login' },
    },
    schemas: {
      Error: { type: 'object', required: ['error'], properties: { error: { type: 'string' }, fields: { type: 'object', additionalProperties: { type: 'string' } } } },
      User: { type: 'object', properties: { username: { type: 'string' }, role: { type: 'string', enum: ['admin', 'teacher'] } } },
      School: {
        type: 'object',
        properties: {
          id: { type: 'string' }, name: { type: 'string' }, city: { type: 'string' }, board: { type: 'string', enum: ['CBSE', 'ICSE', 'State'] },
          contactEmail: { type: 'string', format: 'email' }, phone: { type: 'string', nullable: true }, createdAt: { type: 'string', format: 'date-time' }, studentCount: { type: 'integer' },
        },
      },
      SchoolInput: {
        type: 'object', required: ['name', 'city', 'board', 'contactEmail'],
        properties: { name: { type: 'string' }, city: { type: 'string' }, board: { type: 'string', enum: ['CBSE', 'ICSE', 'State'] }, contactEmail: { type: 'string', format: 'email' }, phone: { type: 'string', pattern: '^[0-9]{10}$' } },
      },
      Student: {
        type: 'object',
        properties: { student_id: { type: 'string' }, first_name: { type: 'string' }, last_name: { type: 'string' }, grade: { type: 'string' }, dob: { type: 'string' } },
      },
      UploadResult: {
        type: 'object',
        properties: {
          imported: { type: 'integer' }, rejected: { type: 'integer' },
          rejectedRows: { type: 'array', items: { type: 'object', properties: { row: { type: 'integer' }, student_id: { type: 'string' }, reason: { type: 'string' } } } },
        },
      },
    },
  },
  paths: {
    '/api/login': {
      post: {
        summary: 'Sign in', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['username', 'password'], properties: { username: { type: 'string' }, password: { type: 'string' } } } } } },
        responses: { 200: { description: 'Signed in; sets the sid cookie', content: { 'application/json': { schema: { type: 'object', properties: { token: { type: 'string' }, username: { type: 'string' }, role: { type: 'string' } } } } } }, 400: err('Missing username or password'), 401: err('Invalid username or password') },
      },
    },
    '/api/logout': { post: { summary: 'Sign out', security: secured, responses: { 200: { description: 'Signed out' } } } },
    '/api/me': { get: { summary: 'Current user', security: secured, responses: { 200: { description: 'The signed-in user', content: { 'application/json': { schema: { $ref: '#/components/schemas/User' } } } }, 401: err('Not logged in') } } },
    '/api/schools': {
      get: {
        summary: 'List schools', security: secured,
        responses: { 200: { description: 'Schools', content: { 'application/json': { schema: { type: 'object', properties: { schools: { type: 'array', items: { $ref: '#/components/schemas/School' } } } } } } }, 401: err('Not logged in'), 503: err('Service temporarily unavailable') },
      },
      post: {
        summary: 'Create a school (admin only)', security: secured,
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/SchoolInput' } } } },
        responses: { 201: { description: 'Created', content: { 'application/json': { schema: { type: 'object', properties: { school: { $ref: '#/components/schemas/School' } } } } } }, 400: err('Validation failed (see fields)'), 401: err('Not logged in'), 403: err('Not an admin'), 409: err('A school with this name already exists'), 500: err('Server error') },
      },
    },
    '/api/schools/{id}': {
      get: {
        summary: 'School detail', security: secured, parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'School', content: { 'application/json': { schema: { type: 'object', properties: { school: { $ref: '#/components/schemas/School' } } } } } }, 401: err('Not logged in'), 404: err('School not found') },
      },
    },
    '/api/schools/{id}/students': {
      get: {
        summary: 'List a school\'s students', security: secured, parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Students', content: { 'application/json': { schema: { type: 'object', properties: { total: { type: 'integer' }, students: { type: 'array', items: { $ref: '#/components/schemas/Student' } } } } } } }, 401: err('Not logged in'), 404: err('School not found') },
      },
      post: {
        summary: 'Upload a students CSV (admin only, max 1 MB)', security: secured, parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        description: 'Required columns: student_id, first_name, last_name, grade, dob. Rows with a duplicate student_id are rejected; valid rows are imported.',
        requestBody: { required: true, content: { 'multipart/form-data': { schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } } } } },
        responses: { 201: { description: 'Import summary', content: { 'application/json': { schema: { $ref: '#/components/schemas/UploadResult' } } } }, 400: err('Missing columns, empty file, or not a CSV'), 401: err('Not logged in'), 403: err('Not an admin'), 404: err('School not found'), 413: err('File larger than 1 MB'), 500: err('Server error') },
      },
    },
  },
};
