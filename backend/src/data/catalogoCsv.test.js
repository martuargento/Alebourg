const test = require('node:test');
const assert = require('node:assert/strict');
const { parsearCatalogoCsv } = require('./catalogoCsv');

test('parsea encabezado con BOM, comas citadas, comillas escapadas y CRLF', () => {
  const csv = '\uFEFFtitulo,categoria,id,precio,imagen\r\n'
    + '"Funda, ""Premium""",Accesorios,10734,"5,746 ",https://example.com/10734.jpg\r\n';

  assert.deepEqual(parsearCatalogoCsv(csv), [{
    id: 10734,
    titulo: 'Funda, "Premium"',
    imagen: 'https://example.com/10734.jpg',
    precio: '5,746',
    categoria: 'Accesorios',
    orden: 0,
  }]);
});

test('acepta delimitador punto y coma y saltos de línea dentro de un campo citado', () => {
  const csv = 'categoria;id;imagen;precio;titulo\n'
    + 'Audio;10735;https://example.com/10735.jpg;5746;"Auricular\ninalámbrico"';

  assert.equal(parsearCatalogoCsv(csv)[0].titulo, 'Auricular\ninalámbrico');
});

test('rechaza encabezados incompletos, filas truncadas e IDs duplicados', () => {
  assert.throws(() => parsearCatalogoCsv('id,titulo\n1,Producto'), /debe incluir las columnas/);
  assert.throws(
    () => parsearCatalogoCsv('categoria,id,imagen,precio,titulo\nAudio,1,https://example.com,10'),
    /se esperaban 5/,
  );
  assert.throws(
    () => parsearCatalogoCsv('categoria,id,imagen,precio,titulo\nAudio,1,https://example.com,10,Uno\nAudio,1,https://example.com,20,Dos'),
    /aparece más de una vez/,
  );
});

test('rechaza precios, imágenes y comillas mal formadas', () => {
  assert.throws(
    () => parsearCatalogoCsv('categoria,id,imagen,precio,titulo\nAudio,1,https://example.com,5.7.4,Uno'),
    /precio inválido/,
  );
  assert.throws(
    () => parsearCatalogoCsv('categoria,id,imagen,precio,titulo\nAudio,1,javascript:alert(1),10,Uno'),
    /HTTP o HTTPS/,
  );
  assert.throws(
    () => parsearCatalogoCsv('categoria,id,imagen,precio,titulo\nAudio,1,https://example.com,10,"Uno"x'),
    /comillas mal formadas|contenido después de cerrar comillas/,
  );
});
