export async function authorizeRequest(request) {
  return request.headers['x-test-auth'] === 'test-only';
}
