var test = require('node:test');
var assert = require('node:assert/strict');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');

test('invoice figures match the totals used to bill an HSN-rated order', function () {
  var items = [{
    id: 1,
    sku: 'RICE-1',
    name: 'Rice',
    hsn: '1006',
    price: 100,
    qty: 2
  }];
  var billed = pricing.computeTotals(items, '');
  var invoiceFigures = invoice.computeInvoiceFigures({ items: items, coupon: '' });

  assert.equal(invoiceFigures.tax, billed.tax);
  assert.equal(invoiceFigures.cgst, billed.cgst);
  assert.equal(invoiceFigures.sgst, billed.sgst);
  assert.equal(invoiceFigures.total, billed.total);
});

test('invoice resolves GST from HSN when an order line has only an HSN', function () {
  var items = [{
    id: 1,
    sku: 'RICE-1',
    name: 'Rice',
    hsn: '1006',
    price: 100,
    qty: 2
  }];
  var billed = pricing.computeTotals(items, '');
  var invoiceFigures = invoice.computeInvoiceFigures({ items: items, coupon: '' });

  assert.equal(billed.tax, 10);
  assert.equal(billed.total, 210);
  assert.equal(invoiceFigures.rows[0].gstPercent, 5);
  assert.equal(invoiceFigures.tax, billed.tax);
  assert.equal(invoiceFigures.cgst, billed.cgst);
  assert.equal(invoiceFigures.sgst, billed.sgst);
  assert.equal(invoiceFigures.total, billed.total);
});

test('invoice calculates flat-coupon GST on the discounted taxable line', function () {
  var items = [{
    id: 2,
    name: 'Rice',
    hsn: '1006',
    gstRate: 5,
    price: 300,
    qty: 1
  }];
  var billed = pricing.computeTotals(items, 'FLAT50');
  var invoiceFigures = invoice.computeInvoiceFigures({ items: items, coupon: 'FLAT50' });

  assert.equal(billed.discount, 50);
  assert.equal(billed.tax, 12.5);
  assert.equal(billed.total, 262.5);
  assert.equal(invoiceFigures.discount, 50);
  assert.equal(invoiceFigures.tax, billed.tax);
  assert.equal(invoiceFigures.cgst, billed.cgst);
  assert.equal(invoiceFigures.sgst, billed.sgst);
  assert.equal(invoiceFigures.total, billed.total);
});

test('invoice applies percent coupons using the configured subtotal discount', function () {
  var items = [{
    id: 3,
    name: 'Rice',
    hsn: '1006',
    gstRate: 5,
    price: 1000,
    qty: 1
  }];
  var billed = pricing.computeTotals(items, 'WELCOME');
  var invoiceFigures = invoice.computeInvoiceFigures({ items: items, coupon: 'WELCOME' });

  assert.equal(billed.discount, 50);
  assert.equal(billed.tax, 47.5);
  assert.equal(billed.total, 997.5);
  assert.equal(invoiceFigures.discount, billed.discount);
  assert.equal(invoiceFigures.tax, billed.tax);
  assert.equal(invoiceFigures.total, billed.total);
});

test('invoice applies the configured percent-coupon maximum discount', function () {
  var items = [{
    id: 4,
    name: 'Rice',
    hsn: '1006',
    gstRate: 5,
    price: 3000,
    qty: 1
  }];
  var billed = pricing.computeTotals(items, 'WELCOME');
  var invoiceFigures = invoice.computeInvoiceFigures({ items: items, coupon: 'WELCOME' });

  assert.equal(billed.discount, 100);
  assert.equal(billed.tax, 145);
  assert.equal(billed.total, 3045);
  assert.equal(invoiceFigures.discount, billed.discount);
  assert.equal(invoiceFigures.tax, billed.tax);
  assert.equal(invoiceFigures.total, billed.total);
});

test('invoice line GST amounts add up to invoice GST after per-line rounding', function () {
  var items = [
    { id: 5, name: 'Small item A', price: 0.03, qty: 1 },
    { id: 6, name: 'Small item B', price: 0.03, qty: 1 }
  ];
  var billed = pricing.computeTotals(items, '');
  var invoiceFigures = invoice.computeInvoiceFigures({ items: items, coupon: '' });

  assert.deepEqual(invoiceFigures.rows.map(function (row) { return row.lineTax; }), [0.01, 0.01]);
  assert.equal(invoiceFigures.tax, 0.02);
  assert.equal(invoiceFigures.cgst + invoiceFigures.sgst, 0.02);
  assert.equal(invoiceFigures.tax, billed.tax);
  assert.equal(invoiceFigures.total, billed.total);
});

test('rendered invoice shows billed GST and total without a mismatch notice', function () {
  var order = {
    id: 7,
    date: '2026-11-29',
    customer: 'In-memory customer',
    paymentMode: 'cash',
    coupon: '',
    items: [{
      id: 7,
      sku: 'RICE-1',
      name: 'Rice',
      hsn: '1006',
      price: 100,
      qty: 2
    }],
    total: 210
  };
  var html = invoice.render(order);

  assert.match(html, /Invoice Total<\/td><td class="r">[^<]*210\.00/);
  assert.match(html, /GST %<\/th>/);
  assert.match(html, />5%<\/td>/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});
