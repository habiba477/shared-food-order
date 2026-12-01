// A minimal stand-in for the three React hooks the ViewModels use.
let current = null;

export function useState(initial) {
  const host = current;
  const index = host.cursor++;
  if (!(index in host.slots)) host.slots[index] = initial;
  const setState = (next) => {
    host.slots[index] = typeof next === 'function' ? next(host.slots[index]) : next;
  };
  return [host.slots[index], setState];
}

export function useRef(initial) {
  const [ref] = useState({ current: initial });
  return ref;
}

export function useEffect(effect, deps) {
  const host = current;
  const index = host.cursor++;
  const previous = host.slots[index];
  const changed = !previous || deps.some((dep, i) => dep !== previous.deps[i]);
  if (!changed) return;
  host.effects.push(() => {
    previous?.cleanup?.();
    host.slots[index] = { deps, cleanup: effect() };
  });
}

// `view` re-renders on every read, so it always reflects the latest state.
export function renderHook(hook) {
  const host = { slots: [], cursor: 0, effects: [] };
  const render = () => {
    host.cursor = 0;
    current = host;
    const result = hook();
    host.effects.splice(0).forEach((run) => run());
    return result;
  };
  render();
  return {
    get view() {
      return render();
    },
    unmount() {
      host.slots.forEach((slot) => slot?.cleanup?.());
    },
  };
}
