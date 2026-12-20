// Unit-test adapter only. Forward to the suite's in-memory fetch stub.
// The product calls PostgreSQL via KeySession, never the Data API.
export const fixtureSession = {
  call(tool: string, params: Record<string, unknown>) {
    return fetch('https://invalid.example/rest/v1/rpc/' + tool, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'Content-Profile': 'api',
        'Accept-Profile': 'api',
      },
      body: JSON.stringify(params),
    });
  },
};
