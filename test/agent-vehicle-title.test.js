'use strict';
// A vehicle name with regex characters ("Gold+", "(…1234)") must never break the card title.
const test = require('node:test');
const assert = require('node:assert');
const { withoutVehicle } = require('../lib/agent');

test('the card title drops the vehicle even when its name has + . ( ) in it', () => {
  assert.strictEqual(withoutVehicle('Tata Ace Gold+ starting misfire aur white smoke', ['Tata Ace Gold+']), 'Starting misfire aur white smoke');
  assert.strictEqual(withoutVehicle('Honda City (…1234) brake noise problem', ['Honda City (…1234)']), 'Brake noise problem');
  assert.strictEqual(withoutVehicle('Ashok Leyland Dost+ engine overheating', ['Ashok Leyland Dost+', 'Dost.']), 'Engine overheating');
});
