/* global afterEach */
const { focusManager, onlineManager } = require('@tanstack/react-query');
const { cleanup } = require('@testing-library/react-native');
const { queryClient } = require('@/query');
const { clearSession } = require('@/session');

// The app has one query client, and each test starts with it empty. Tests keep the app's own retry
// rules but do not wait between tries.
const defaults = queryClient.getDefaultOptions();
queryClient.setDefaultOptions({
  queries: { ...defaults.queries, gcTime: Infinity, retryDelay: 0 },
  mutations: { ...defaults.mutations, retryDelay: 0 },
});
// Each test also starts signed out, online and in front. The screen is unmounted first, so signing
// out does not update a screen that is going away.
afterEach(async () => {
  await cleanup();
  clearSession();
  queryClient.clear();
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
});
