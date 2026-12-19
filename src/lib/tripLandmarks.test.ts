import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isAllowedLandmarkUrl,
  resolveDestinationMeta,
  resolveOriginFromCountry,
} from './tripLandmarks.ts';

test('resolveDestinationMeta maps known aviation destinations to IATA and iconic landmarks', () => {
  const accra = resolveDestinationMeta('Accra, Ghana');
  assert.equal(accra.cityLabel, 'Accra');
  assert.equal(accra.iataCode, 'ACC');
  assert.equal(accra.landmarkQuery, 'Black_Star_Gate');

  const doha = resolveDestinationMeta('Doha');
  assert.equal(doha.iataCode, 'DOH');
  assert.equal(doha.landmarkQuery, 'Museum_of_Islamic_Art,_Doha');

  const paris = resolveDestinationMeta('Paris, France');
  assert.equal(paris.iataCode, 'CDG');
  assert.equal(paris.landmarkQuery, 'Eiffel_Tower');

  const berlin = resolveDestinationMeta('Berlin layover');
  assert.equal(berlin.iataCode, 'BER');
  assert.equal(berlin.landmarkQuery, 'Brandenburg_Gate');
});

test('resolveDestinationMeta gracefully handles custom destinations without fabricating IATA codes', () => {
  const custom = resolveDestinationMeta('Timbuktu');
  assert.equal(custom.cityLabel, 'Timbuktu');
  assert.equal(custom.iataCode, null);
  assert.equal(custom.landmarkQuery, 'Timbuktu');

  assert.equal(resolveDestinationMeta('Ukraine').iataCode, null);
  assert.equal(resolveDestinationMeta('Fukuoka').iataCode, null);

  const withExplicitCode = resolveDestinationMeta('Valletta (MLA)');
  assert.equal(withExplicitCode.iataCode, 'MLA');
});

test('resolveOriginFromCountry maps home country cleanly', () => {
  const qatar = resolveOriginFromCountry('Qatar');
  assert.equal(qatar.cityLabel, 'Doha');
  assert.equal(qatar.iataCode, 'DOH');

  const unknown = resolveOriginFromCountry('Atlantis');
  assert.equal(unknown.cityLabel, 'Atlantis');
  assert.equal(unknown.iataCode, null);
});

test('isAllowedLandmarkUrl enforces HTTPS Wikimedia allowlist', () => {
  assert.equal(
    isAllowedLandmarkUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Arch.jpg/320px-Arch.jpg'),
    true,
  );
  assert.equal(isAllowedLandmarkUrl('http://upload.wikimedia.org/foo.jpg'), false);
  assert.equal(isAllowedLandmarkUrl('https://evil.example.com/tracker.jpg'), false);
  assert.equal(isAllowedLandmarkUrl('javascript:alert(1)'), false);
  assert.equal(isAllowedLandmarkUrl(''), false);
});
