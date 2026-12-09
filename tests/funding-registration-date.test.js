'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');const {formatFundingRegistrationDate:f}=require('../lib/funding-registration-date');
test('funding registration dates are localised with an explicit UTC timezone',()=>{
 const labels=require('../data/funding-registration-date-translations.json'),langs=require('../data/funding-translations.json');assert.deepEqual(Object.keys(labels).sort(),Object.keys(langs).sort());
 for(const lang of Object.keys(labels)){assert.ok(labels[lang].includes('UTC'));assert.equal(f('2026-01-01T07:30:00+07:00',lang),f('2026-01-01T00:30:00Z',lang));assert.ok(f('2026-01-01T00:30:00.123456+00:00',lang));}
 for(const value of [null,undefined,0,'','2026-01-01','2026-01-01T00:00:00','not-a-date','2026-99-99T00:00:00Z','2026-02-30T13:30:00Z','1900-02-29T00:00:00Z','2026-04-31T00:00:00Z','2026-01-01T24:00:00Z','2026-01-01T00:00:60Z','2026-01-01T00:00:00-00:00','2026-01-01T00:00:00+24:00'])assert.equal(f(value,'en'),null);
 assert.ok(f('2000-02-29T23:59:59Z','en'));assert.ok(f('2024-02-29T00:00:00Z','en'));
 assert.equal(f('2026-01-01 07:30:00+07','en'),f('2026-01-01T00:30:00Z','en'));assert.equal(f('2026-01-01T07:30:00+0700','en'),f('2026-01-01T00:30:00Z','en'));
 assert.equal(f('2026-01-01T00:00:00Z','not_a_locale'),null);
});
