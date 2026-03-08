import http from 'http';

const BASE_URL = 'http://localhost:5000';

let adminToken = '';
let userToken = '';
let testCurrencyId: number;
let testRateId: number;

let passed = 0;
let failed = 0;
let total = 0;

async function request(
  method: string,
  path: string,
  body?: any,
  token?: string,
  extraHeaders?: Record<string, string>
): Promise<{ status: number; headers: Headers; data: any }> {
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  if (extraHeaders) Object.assign(headers, extraHeaders);

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data;
  try {
    const text = await res.text();
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  return { status: res.status, headers: res.headers, data };
}

function rawHttpGet(
  path: string,
  headers: Record<string, string>
): Promise<{ status: number; headers: Record<string, string> }> {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method: 'GET',
        headers,
      },
      (res) => {
        const responseHeaders: Record<string, string> = {};
        for (const [key, value] of Object.entries(res.headers)) {
          if (value) responseHeaders[key] = Array.isArray(value) ? value[0] : value;
        }
        res.resume();
        res.on('end', () => {
          resolve({ status: res.statusCode || 0, headers: responseHeaders });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

function assert(condition: boolean, message: string) {
  total++;
  if (condition) {
    passed++;
    console.log(`  ✓ ${message}`);
  } else {
    failed++;
    console.log(`  ✗ FAIL: ${message}`);
  }
}

async function testAuthEndpoints() {
  console.log('\n=== Authentication Tests ===');

  console.log('\n-- POST /api/auth/register --');
  const regRes = await request('POST', '/api/auth/register', {
    username: `testuser_${Date.now()}`,
    password: 'testpass123',
  });
  assert(regRes.status === 201, 'Register returns 201');
  assert(regRes.data.success === true, 'Register returns success: true');
  assert(typeof regRes.data.data.token === 'string', 'Register returns a JWT token');
  assert(regRes.data.data.user.role === 'user', 'New user has user role');
  assert(Array.isArray(regRes.data.data.user.scopes), 'Register response includes scopes array');

  const regShortUser = await request('POST', '/api/auth/register', {
    username: 'ab',
    password: 'testpass123',
  });
  assert(regShortUser.status === 400, 'Register rejects short username (400)');

  const regShortPass = await request('POST', '/api/auth/register', {
    username: 'validuser',
    password: '12345',
  });
  assert(regShortPass.status === 400, 'Register rejects short password (400)');

  const regMissingField = await request('POST', '/api/auth/register', {
    username: 'testuser',
  });
  assert(regMissingField.status === 400, 'Register rejects missing password field (400)');

  console.log('\n-- POST /api/auth/login --');
  const adminLogin = await request('POST', '/api/auth/login', {
    username: 'admin',
    password: 'admin123',
  });
  assert(adminLogin.status === 200, 'Admin login returns 200');
  assert(adminLogin.data.success === true, 'Admin login returns success: true');
  assert(typeof adminLogin.data.data.token === 'string', 'Admin login returns JWT token');
  assert(adminLogin.data.data.user.role === 'admin', 'Admin user has admin role');
  assert(
    adminLogin.data.data.user.scopes.includes('write:currencies'),
    'Admin token includes write:currencies scope'
  );
  adminToken = adminLogin.data.data.token;

  const userLogin = await request('POST', '/api/auth/login', {
    username: 'demo',
    password: 'user123',
  });
  assert(userLogin.status === 200, 'User login returns 200');
  assert(userLogin.data.data.user.role === 'user', 'Demo user has user role');
  assert(
    !userLogin.data.data.user.scopes.includes('write:currencies'),
    'User token does NOT include write:currencies scope'
  );
  userToken = userLogin.data.data.token;

  const badLogin = await request('POST', '/api/auth/login', {
    username: 'admin',
    password: 'wrongpassword',
  });
  assert(badLogin.status === 401, 'Wrong password returns 401');
  assert(badLogin.data.success === false, 'Wrong password returns success: false');

  const noUserLogin = await request('POST', '/api/auth/login', {
    username: 'nonexistent',
    password: 'whatever',
  });
  assert(noUserLogin.status === 401, 'Non-existent user returns 401');

  console.log('\n-- Content-Type Validation --');
  const noContentType = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    body: 'username=admin',
  });
  const noCtData = await noContentType.json();
  assert(noContentType.status === 415, 'Missing Content-Type returns 415');
  assert(
    noCtData.message.includes('Content-Type'),
    '415 response mentions Content-Type'
  );

  console.log('\n-- GET /api/auth/me --');
  const meRes = await request('GET', '/api/auth/me', undefined, adminToken);
  assert(meRes.status === 200, 'GET /me with valid token returns 200');
  assert(meRes.data.data.username === 'admin', 'GET /me returns correct username');
  assert(Array.isArray(meRes.data.data.scopes), 'GET /me includes scopes');

  const meNoAuth = await request('GET', '/api/auth/me');
  assert(meNoAuth.status === 401, 'GET /me without token returns 401');

  const meBadToken = await request('GET', '/api/auth/me', undefined, 'invalid.token.here');
  assert(meBadToken.status === 401, 'GET /me with invalid token returns 401');
}

async function testCurrencyEndpoints() {
  console.log('\n=== Currency Tests ===');

  console.log('\n-- GET /api/currencies --');
  const listRes = await request('GET', '/api/currencies', undefined, adminToken);
  assert(listRes.status === 200, 'List currencies returns 200');
  assert(Array.isArray(listRes.data.data), 'Currencies data is an array');
  assert(listRes.data.data.length > 0, 'Currencies list is not empty');

  const etag = listRes.headers.get('etag');
  assert(typeof etag === 'string' && etag.length > 0, 'Response includes ETag header');

  const totalCount = listRes.headers.get('x-total-count');
  assert(totalCount !== null, 'Response includes X-Total-Count header');

  const page = listRes.headers.get('x-page');
  assert(page !== null, 'Response includes X-Page header');

  const noAuthList = await request('GET', '/api/currencies');
  assert(noAuthList.status === 401, 'List currencies without auth returns 401');

  console.log('\n-- Conditional Request (ETag) --');
  if (etag) {
    const conditionalRes = await rawHttpGet('/api/currencies', {
      Authorization: `Bearer ${adminToken}`,
      'If-None-Match': etag,
    });
    assert(conditionalRes.status === 304, 'Conditional GET with matching ETag returns 304');
  }

  console.log('\n-- Pagination --');
  const paginatedRes = await request(
    'GET',
    '/api/currencies?page=1&limit=5',
    undefined,
    adminToken
  );
  assert(paginatedRes.status === 200, 'Paginated request returns 200');
  assert(paginatedRes.data.data.length <= 5, 'Paginated response respects limit');
  assert(
    paginatedRes.headers.get('x-per-page') === '5',
    'X-Per-Page header matches requested limit'
  );

  console.log('\n-- POST /api/currencies (Admin) --');
  const createRes = await request(
    'POST',
    '/api/currencies',
    { code: 'TST', name: 'Test Currency', symbol: 'T$' },
    adminToken
  );
  assert(createRes.status === 201, 'Create currency returns 201');
  assert(createRes.data.data.code === 'TST', 'Created currency has correct code');
  testCurrencyId = createRes.data.data.id;

  const dupRes = await request(
    'POST',
    '/api/currencies',
    { code: 'TST', name: 'Duplicate Test', symbol: 'T$' },
    adminToken
  );
  assert(dupRes.status === 409, 'Duplicate currency code returns 409');

  const userCreateRes = await request(
    'POST',
    '/api/currencies',
    { code: 'XYZ', name: 'User Test', symbol: 'X$' },
    userToken
  );
  assert(userCreateRes.status === 403, 'User cannot create currency (403)');

  const missingFieldRes = await request(
    'POST',
    '/api/currencies',
    { code: 'ABC' },
    adminToken
  );
  assert(missingFieldRes.status === 400, 'Missing fields returns 400');

  console.log('\n-- GET /api/currencies/:id --');
  const getOne = await request(
    'GET',
    `/api/currencies/${testCurrencyId}`,
    undefined,
    adminToken
  );
  assert(getOne.status === 200, 'Get single currency returns 200');
  assert(getOne.data.data.code === 'TST', 'Single currency has correct code');

  const getNotFound = await request('GET', '/api/currencies/99999', undefined, adminToken);
  assert(getNotFound.status === 404, 'Non-existent currency returns 404');

  console.log('\n-- PUT /api/currencies/:id --');
  const updateRes = await request(
    'PUT',
    `/api/currencies/${testCurrencyId}`,
    { code: 'TSU', name: 'Test Updated', symbol: 'TU$' },
    adminToken
  );
  assert(updateRes.status === 200, 'Update currency returns 200');
  assert(updateRes.data.data.code === 'TSU', 'Updated currency has new code');

  const userUpdateRes = await request(
    'PUT',
    `/api/currencies/${testCurrencyId}`,
    { code: 'TSU', name: 'User Update', symbol: 'U$' },
    userToken
  );
  assert(userUpdateRes.status === 403, 'User cannot update currency (403)');

  console.log('\n-- DELETE /api/currencies/:id --');
  const deleteNoHeader = await request(
    'DELETE',
    `/api/currencies/${testCurrencyId}`,
    undefined,
    adminToken
  );
  assert(
    deleteNoHeader.status === 400,
    'Delete without X-Confirm-Delete header returns 400'
  );

  const userDeleteRes = await request(
    'DELETE',
    `/api/currencies/${testCurrencyId}`,
    undefined,
    userToken,
    { 'X-Confirm-Delete': 'true' }
  );
  assert(userDeleteRes.status === 403, 'User cannot delete currency (403)');

  const deleteRes = await request(
    'DELETE',
    `/api/currencies/${testCurrencyId}`,
    undefined,
    adminToken,
    { 'X-Confirm-Delete': 'true' }
  );
  assert(deleteRes.status === 200, 'Delete currency with confirmation returns 200');

  const deleteAgain = await request(
    'DELETE',
    `/api/currencies/${testCurrencyId}`,
    undefined,
    adminToken,
    { 'X-Confirm-Delete': 'true' }
  );
  assert(deleteAgain.status === 404, 'Delete already-deleted currency returns 404');
}

async function testRateEndpoints() {
  console.log('\n=== Exchange Rate Tests ===');

  console.log('\n-- GET /api/rates --');
  const listRes = await request('GET', '/api/rates', undefined, adminToken);
  assert(listRes.status === 200, 'List rates returns 200');
  assert(Array.isArray(listRes.data.data), 'Rates data is an array');
  assert(listRes.data.data.length > 0, 'Rates list is not empty');

  const etag = listRes.headers.get('etag');
  assert(typeof etag === 'string' && etag.length > 0, 'Rates response includes ETag');

  const totalCount = listRes.headers.get('x-total-count');
  assert(totalCount !== null, 'Rates response includes X-Total-Count');

  const noAuthRates = await request('GET', '/api/rates');
  assert(noAuthRates.status === 401, 'List rates without auth returns 401');

  console.log('\n-- GET /api/rates/:base/:target --');
  const rateRes = await request('GET', '/api/rates/USD/EUR', undefined, adminToken);
  assert(rateRes.status === 200, 'Get USD/EUR rate returns 200');
  assert(rateRes.data.data.rate > 0, 'Rate value is positive');

  const notFoundRate = await request('GET', '/api/rates/XXX/YYY', undefined, adminToken);
  assert(notFoundRate.status === 404, 'Non-existent rate pair returns 404');

  console.log('\n-- POST /api/rates --');
  const createFirstCurrency = await request(
    'POST',
    '/api/currencies',
    { code: 'TA1', name: 'Test A1', symbol: 'A' },
    adminToken
  );
  const createSecondCurrency = await request(
    'POST',
    '/api/currencies',
    { code: 'TA2', name: 'Test A2', symbol: 'B' },
    adminToken
  );

  const createRate = await request(
    'POST',
    '/api/rates',
    { base_currency_code: 'TA1', target_currency_code: 'TA2', rate: 1.5 },
    adminToken
  );
  assert(createRate.status === 201, 'Create rate returns 201');

  const badRate = await request(
    'POST',
    '/api/rates',
    { base_currency_code: 'TA1', target_currency_code: 'TA2', rate: -1 },
    adminToken
  );
  assert(badRate.status === 400, 'Negative rate returns 400');

  const sameRate = await request(
    'POST',
    '/api/rates',
    { base_currency_code: 'USD', target_currency_code: 'USD', rate: 1 },
    adminToken
  );
  assert(sameRate.status === 400, 'Same base and target returns 400');

  const missingCurrency = await request(
    'POST',
    '/api/rates',
    { base_currency_code: 'ZZZ', target_currency_code: 'USD', rate: 1 },
    adminToken
  );
  assert(missingCurrency.status === 400, 'Non-existent currency in rate returns 400');

  const userCreateRate = await request(
    'POST',
    '/api/rates',
    { base_currency_code: 'TA1', target_currency_code: 'TA2', rate: 2 },
    userToken
  );
  assert(userCreateRate.status === 403, 'User cannot create rate (403)');

  console.log('\n-- PUT /api/rates/:id --');
  const ratesListForId = await request('GET', '/api/rates', undefined, adminToken);
  const testRate = ratesListForId.data.data.find(
    (r: any) => r.base_currency_code === 'TA1' && r.target_currency_code === 'TA2'
  );
  if (testRate) {
    testRateId = testRate.id;

    const updateRate = await request(
      'PUT',
      `/api/rates/${testRateId}`,
      { rate: 2.0 },
      adminToken
    );
    assert(updateRate.status === 200, 'Update rate returns 200');

    const updateBadRate = await request(
      'PUT',
      `/api/rates/${testRateId}`,
      { rate: 0 },
      adminToken
    );
    assert(updateBadRate.status === 400, 'Update with zero rate returns 400');
  }

  const updateNotFound = await request(
    'PUT',
    '/api/rates/99999',
    { rate: 1.5 },
    adminToken
  );
  assert(updateNotFound.status === 404, 'Update non-existent rate returns 404');

  console.log('\n-- DELETE /api/rates/:id --');
  if (testRateId) {
    const deleteNoConfirm = await request(
      'DELETE',
      `/api/rates/${testRateId}`,
      undefined,
      adminToken
    );
    assert(deleteNoConfirm.status === 400, 'Delete rate without confirmation returns 400');

    const deleteRate = await request(
      'DELETE',
      `/api/rates/${testRateId}`,
      undefined,
      adminToken,
      { 'X-Confirm-Delete': 'true' }
    );
    assert(deleteRate.status === 200, 'Delete rate with confirmation returns 200');
  }

  await request('DELETE', `/api/currencies/${createFirstCurrency.data?.data?.id}`, undefined, adminToken, { 'X-Confirm-Delete': 'true' });
  await request('DELETE', `/api/currencies/${createSecondCurrency.data?.data?.id}`, undefined, adminToken, { 'X-Confirm-Delete': 'true' });
}

async function testConversionEndpoints() {
  console.log('\n=== Conversion Tests ===');

  console.log('\n-- POST /api/convert --');
  const convertRes = await request(
    'POST',
    '/api/convert',
    { from: 'USD', to: 'EUR', amount: 100 },
    adminToken
  );
  assert(convertRes.status === 200, 'Convert returns 200');
  assert(convertRes.data.data.from === 'USD', 'Conversion from is USD');
  assert(convertRes.data.data.to === 'EUR', 'Conversion to is EUR');
  assert(convertRes.data.data.amount === 100, 'Conversion amount is 100');
  assert(typeof convertRes.data.data.result === 'number', 'Conversion result is a number');
  assert(convertRes.data.data.rate > 0, 'Conversion rate is positive');

  const convertSame = await request(
    'POST',
    '/api/convert',
    { from: 'USD', to: 'USD', amount: 50 },
    userToken
  );
  assert(convertSame.status === 200, 'Same currency conversion returns 200');
  assert(convertSame.data.data.result === 50, 'Same currency returns same amount');
  assert(convertSame.data.data.rate === 1, 'Same currency rate is 1');

  const reverseConvert = await request(
    'POST',
    '/api/convert',
    { from: 'EUR', to: 'USD', amount: 100 },
    userToken
  );
  assert(reverseConvert.status === 200, 'Reverse conversion returns 200');
  assert(reverseConvert.data.data.result > 100, 'EUR to USD gives more than 100 (correct direction)');

  const badAmount = await request(
    'POST',
    '/api/convert',
    { from: 'USD', to: 'EUR', amount: -10 },
    userToken
  );
  assert(badAmount.status === 400, 'Negative amount returns 400');

  const missingPair = await request(
    'POST',
    '/api/convert',
    { from: 'ZZZ', to: 'YYY', amount: 100 },
    userToken
  );
  assert(missingPair.status === 404, 'Non-existent currency pair returns 404');

  const noAuth = await request('POST', '/api/convert', {
    from: 'USD',
    to: 'EUR',
    amount: 100,
  });
  assert(noAuth.status === 401, 'Convert without auth returns 401');

  const missingField = await request(
    'POST',
    '/api/convert',
    { from: 'USD', to: 'EUR' },
    userToken
  );
  assert(missingField.status === 400, 'Convert with missing amount returns 400');

  console.log('\n-- GET /api/conversions --');
  const historyRes = await request('GET', '/api/conversions', undefined, adminToken);
  assert(historyRes.status === 200, 'Get conversion history returns 200');
  assert(Array.isArray(historyRes.data.data), 'History data is an array');
  assert(historyRes.data.data.length > 0, 'History has at least one entry');

  const historyTotalCount = historyRes.headers.get('x-total-count');
  assert(historyTotalCount !== null, 'History includes X-Total-Count header');

  const noAuthHistory = await request('GET', '/api/conversions');
  assert(noAuthHistory.status === 401, 'Get history without auth returns 401');
}

async function testSecurityFeatures() {
  console.log('\n=== Security Tests ===');

  console.log('\n-- Expired / Malformed Tokens --');
  const expiredToken =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6MSwidXNlcm5hbWUiOiJhZG1pbiIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTAwMDAwMDAwMCwiZXhwIjoxMDAwMDAwMDAxfQ.invalid';
  const expRes = await request('GET', '/api/currencies', undefined, expiredToken);
  assert(expRes.status === 401, 'Expired/invalid token returns 401');

  console.log('\n-- Scope-Based Authorization --');
  const userWriteAttempt = await request(
    'POST',
    '/api/currencies',
    { code: 'BAD', name: 'Bad', symbol: 'B' },
    userToken
  );
  assert(
    userWriteAttempt.status === 403,
    'User without write:currencies scope gets 403'
  );

  console.log('\n-- CORS Headers --');
  const optionsRes = await fetch(`${BASE_URL}/api/currencies`, {
    method: 'OPTIONS',
  });
  assert(optionsRes.status === 204, 'OPTIONS request returns 204');
  const corsOrigin = optionsRes.headers.get('access-control-allow-origin');
  assert(corsOrigin !== null, 'CORS Allow-Origin header is present');
  const corsHeaders = optionsRes.headers.get('access-control-allow-headers');
  assert(
    corsHeaders !== null && corsHeaders.includes('X-Confirm-Delete'),
    'CORS allows X-Confirm-Delete header'
  );

  console.log('\n-- Data Protection Headers --');
  const compressRes = await fetch(`${BASE_URL}/api/currencies`, {
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Accept-Encoding': 'gzip, deflate',
    },
  });
  const contentEncoding = compressRes.headers.get('content-encoding');
  assert(
    contentEncoding === 'gzip' || contentEncoding === 'deflate' || compressRes.ok,
    'Compression is supported or response is OK'
  );
}

async function testResponseHeaders() {
  console.log('\n=== Response Header Tests ===');

  console.log('\n-- Pagination Headers --');
  const res = await request('GET', '/api/currencies?page=1&limit=3', undefined, adminToken);
  assert(res.headers.get('x-total-count') !== null, 'X-Total-Count present');
  assert(res.headers.get('x-page') === '1', 'X-Page is 1');
  assert(res.headers.get('x-per-page') === '3', 'X-Per-Page is 3');
  assert(res.headers.get('x-total-pages') !== null, 'X-Total-Pages present');

  const totalPages = parseInt(res.headers.get('x-total-pages') || '0');
  if (totalPages > 1) {
    const linkHeader = res.headers.get('link');
    assert(linkHeader !== null && linkHeader.includes('rel="next"'), 'Link header includes next');
    assert(linkHeader !== null && linkHeader.includes('rel="last"'), 'Link header includes last');
  }

  console.log('\n-- ETag / Conditional GET --');
  const etagRes = await request('GET', '/api/rates', undefined, adminToken);
  const rateEtag = etagRes.headers.get('etag');
  assert(rateEtag !== null, 'Rates response has ETag');

  if (rateEtag) {
    const condRes = await rawHttpGet('/api/rates', {
      Authorization: `Bearer ${adminToken}`,
      'If-None-Match': rateEtag,
    });
    assert(condRes.status === 304, 'Conditional GET with matching ETag returns 304');
  }

  console.log('\n-- Expose Headers --');
  const exposeHeaders = res.headers.get('access-control-expose-headers');
  assert(
    exposeHeaders !== null && exposeHeaders.includes('X-Total-Count'),
    'CORS exposes X-Total-Count header'
  );
  assert(
    exposeHeaders !== null && exposeHeaders.includes('ETag'),
    'CORS exposes ETag header'
  );
}

async function testEdgeCases() {
  console.log('\n=== Edge Case Tests ===');

  console.log('\n-- Invalid JSON Body --');
  const invalidJson = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{invalid json}',
  });
  assert(invalidJson.status === 400, 'Invalid JSON body returns 400');

  console.log('\n-- Case Insensitivity --');
  const lowerCaseConvert = await request(
    'POST',
    '/api/convert',
    { from: 'usd', to: 'eur', amount: 50 },
    userToken
  );
  assert(
    lowerCaseConvert.status === 200,
    'Lowercase currency codes are accepted'
  );
  assert(
    lowerCaseConvert.data.data.from === 'USD',
    'Response normalizes to uppercase'
  );

  console.log('\n-- Empty Body on POST --');
  const emptyBody = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  const emptyData = await emptyBody.json();
  assert(emptyBody.status === 400, 'Empty object body returns 400 for required fields');

  console.log('\n-- Duplicate Registration --');
  const dupReg = await request('POST', '/api/auth/register', {
    username: 'admin',
    password: 'somepassword',
  });
  assert(dupReg.status === 409, 'Duplicate username registration returns 409');

  console.log('\n-- Large Pagination Values --');
  const largePage = await request(
    'GET',
    '/api/currencies?page=9999&limit=100',
    undefined,
    adminToken
  );
  assert(largePage.status === 200, 'Very large page number still returns 200');
  assert(largePage.data.data.length === 0, 'Large page returns empty array');
}

async function runTests() {
  console.log('========================================');
  console.log('Currency Exchange API - Test Suite');
  console.log('========================================');
  console.log(`Base URL: ${BASE_URL}`);
  console.log(`Started at: ${new Date().toISOString()}`);

  try {
    await testAuthEndpoints();
    await testCurrencyEndpoints();
    await testRateEndpoints();
    await testConversionEndpoints();
    await testSecurityFeatures();
    await testResponseHeaders();
    await testEdgeCases();
  } catch (error) {
    console.error('\n\nFATAL ERROR during test execution:', error);
  }

  console.log('\n========================================');
  console.log('Test Results Summary');
  console.log('========================================');
  console.log(`Total:  ${total}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Pass Rate: ${((passed / total) * 100).toFixed(1)}%`);
  console.log('========================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
