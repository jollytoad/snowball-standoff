// Touch-first device detection, decided once at load. Matches the
// criterion used to show the touch pads (coarse primary pointer).
// ?touch=1 forces touch presentation on any device, for testing.
export const IS_TOUCH =
  (typeof URLSearchParams === 'function'
    && new URLSearchParams(location.search).has('touch'))
  || (typeof matchMedia === 'function'
    && matchMedia('(pointer: coarse)').matches);
