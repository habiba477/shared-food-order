// Tests change these to simulate the device. `shares` records what was shared.
export const native = {
  appStateListener: null,
  openSettings: async () => {},
  shares: [],
  share: async () => ({ action: 'sharedAction' }),
};

export const Share = {
  sharedAction: 'sharedAction',
  dismissedAction: 'dismissedAction',
  share: (content, options) => {
    native.shares.push({ content, options });
    return native.share(content, options);
  },
};

export const AppState = {
  addEventListener(_event, listener) {
    native.appStateListener = listener;
    return {
      remove() {
        native.appStateListener = null;
      },
    };
  },
};

export const Linking = {
  openSettings: () => native.openSettings(),
};
