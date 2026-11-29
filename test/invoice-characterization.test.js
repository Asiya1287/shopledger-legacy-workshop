const test = require('node:test');
const assert = require('node:assert/strict');

const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

function orderFor(items, coupon) {
  const billed = pricing.computeTotals(items, coupon || '');

  return {
    id: 41,
    date: '2026-11-29',
    customer: 'Test Customer',
    paymentMode: 'cash',
    status: 'completed',
    items,
    coupon: coupon || '',
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  };
}

test('invoice uses the billed HSN GST slab', function () {
  const order = orderFor([
    { id: 1, name: 'Rice', sku: 'RICE', hsn: '1006', price: 100, qty: 1 }
  ]);

  const billed = pricing.computeTotals(order.items, order.coupon);
  const figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(
    { tax: billed.tax, total: billed.total, lineGstPercent: billed.lines[0].gstPercent },
    { tax: 5, total: 105, lineGstPercent: 5 }
  );
  assert.deepEqual(
    { tax: figures.tax, total: figures.total, lineGstPercent: figures.rows[0].gstPercent },
    { tax: 5, total: 105, lineGstPercent: 5 }
  );
});

test('invoice applies flat-coupon discount before calculating GST', function () {
  const order = orderFor([
    { id: 2, name: 'Tea', sku: 'TEA', hsn: '0902', price: 1000, qty: 1 }
  ], 'FLAT50');

  const billed = pricing.computeTotals(order.items, order.coupon);
  const figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(
    { discount: billed.discount, tax: billed.tax, total: billed.total },
    { discount: 50, tax: 171, total: 1121 }
  );
  assert.deepEqual(
    { discount: figures.discount, tax: figures.tax, total: figures.total },
    { discount: 50, tax: 171, total: 1121 }
  );
});

test('invoice matches billed percent-coupon GST and discount breakdown', function () {
  const order = orderFor([
    { id: 3, name: 'Tea', sku: 'TEA', hsn: '0902', price: 1000, qty: 1 }
  ], 'SAVE10');

  const billed = pricing.computeTotals(order.items, order.coupon);
  const figures = invoice.computeInvoiceFigures(order);
  const html = invoice.render(order);

  assert.deepEqual(
    { discount: billed.discount, tax: billed.tax, cgst: billed.cgst, sgst: billed.sgst, total: billed.total },
    { discount: 100, tax: 162, cgst: 81, sgst: 81, total: 1062 }
  );
  assert.deepEqual(
    { discount: figures.discount, tax: figures.tax, cgst: figures.cgst, sgst: figures.sgst, total: figures.total, lineTax: figures.rows[0].lineTax },
    { discount: 100, tax: 162, cgst: 81, sgst: 81, total: 1062, lineTax: 162 }
  );

  assert.match(html, /Coupon Discount \(SAVE10\)/);
  assert.match(html, /CGST \+ SGST \(Total GST\)<\/td><td class="r">[^<]*162\.00/);
  assert.match(html, /Invoice Total<\/td><td class="r">[^<]*1062\.00/);
  assert.doesNotMatch(html, /class="warn-box"/);
});

