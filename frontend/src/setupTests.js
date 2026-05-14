import '@testing-library/jest-dom';

// Polyfill TextEncoder / TextDecoder for jsdom (needed by react-router v7)
const { TextEncoder, TextDecoder } = require('util');
if (typeof global.TextEncoder === 'undefined') {
  global.TextEncoder = TextEncoder;
}
if (typeof global.TextDecoder === 'undefined') {
  global.TextDecoder = TextDecoder;
}
