const test = require('node:test');
const assert = require('node:assert/strict');
const { analizarImportacion } = require('./product.controller');

function producto(id) {
  return { id, titulo: `Producto ${id}`, precio: '100', categoria: 'audio', imagen: '', orden: 0 };
}

function personalizacion(id, campos = {}) {
  return {
    id,
    manual: false,
    titulo: null,
    categoria: null,
    precioProveedor: null,
    precioFinal: null,
    imagen: null,
    galeriaPersonalizada: false,
    ...campos,
  };
}

test('la importación retira intactos, conserva personalizados ausentes y encola los personalizados', () => {
  const resumen = analizarImportacion(
    [producto(1), producto(2), producto(6)],
    [producto(1), producto(2), producto(3), producto(4)],
    [
      personalizacion(2, { precioProveedor: '120' }),
      personalizacion(4, { titulo: 'Título editado' }),
      personalizacion(-1, { manual: true, titulo: 'Producto manual' }),
    ],
  );

  assert.deepEqual({
    total: resumen.total,
    added: resumen.added,
    updated: resumen.updated,
    deleted: resumen.deleted,
    preservedMissing: resumen.preservedMissing,
    pendingReviewIds: resumen.pendingReviewIds,
  }, {
    total: 3,
    added: 1,
    updated: 2,
    deleted: 1,
    preservedMissing: 1,
    pendingReviewIds: [2, 4],
  });
});

test('rechaza un ID CSV que ya pertenece a un producto manual', () => {
  assert.throws(
    () => analizarImportacion(
      [producto(5)],
      [],
      [personalizacion(5, { manual: true })],
    ),
    { statusCode: 400 },
  );
});

test('conserva y encola productos ausentes marcados como oferta o más vendidos', () => {
  const resumen = analizarImportacion(
    [producto(1)],
    [producto(1), producto(7), producto(8)],
    [
      personalizacion(7, { masVendido: true }),
      personalizacion(8, { enOferta: true }),
    ],
  );

  assert.equal(resumen.deleted, 0);
  assert.equal(resumen.preservedMissing, 2);
  assert.deepEqual(resumen.pendingReviewIds, [7, 8]);
});

test('los productos destacados que siguen en el CSV no requieren revisión de personalización', () => {
  const resumen = analizarImportacion(
    [producto(9)],
    [producto(9)],
    [personalizacion(9, { masVendido: true, enOferta: true })],
  );

  assert.equal(resumen.deleted, 0);
  assert.equal(resumen.preservedMissing, 0);
  assert.deepEqual(resumen.pendingReviewIds, []);
});
