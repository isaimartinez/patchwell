/* global afterEach */
const { queryClient } = require('@/query');

// The app has one query client. Each test starts with it empty, and a failed request is not retried,
// so the error state shows at once.
queryClient.setDefaultOptions({
  queries: { ...queryClient.getDefaultOptions().queries, retry: false, gcTime: Infinity },
});
afterEach(() => queryClient.clear());
