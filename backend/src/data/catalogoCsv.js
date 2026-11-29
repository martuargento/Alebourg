const COLUMNAS_REQUERIDAS = ['categoria', 'id', 'imagen', 'precio', 'titulo'];
const MAX_FILAS_CATALOGO = 30000;

function leerFilasCsv(texto, delimitador) {
  const filas = [];
  let fila = [];
  let campo = '';
  let entreComillas = false;
  let despuesDeComillas = false;

  for (let indice = 0; indice < texto.length; indice += 1) {
    const caracter = texto[indice];
    if (entreComillas) {
      if (caracter === '"') {
        if (texto[indice + 1] === '"') {
          campo += '"';
          indice += 1;
        } else {
          entreComillas = false;
          despuesDeComillas = true;
        }
      } else {
        campo += caracter;
      }
      continue;
    }

    if (caracter === delimitador) {
      fila.push(campo);
      campo = '';
      despuesDeComillas = false;
    } else if (caracter === '\n' || caracter === '\r') {
      fila.push(campo);
      if (fila.some((valor) => valor.trim() !== '')) filas.push(fila);
      fila = [];
      campo = '';
      despuesDeComillas = false;
      if (caracter === '\r' && texto[indice + 1] === '\n') indice += 1;
    } else if (despuesDeComillas && /\s/.test(caracter)) {
      continue;
    } else if (despuesDeComillas) {
      throw new Error(`El CSV tiene contenido después de cerrar comillas cerca del carácter ${indice + 1}.`);
    } else if (caracter === '"' && campo.length === 0) {
      entreComillas = true;
    } else if (caracter === '"') {
      throw new Error(`El CSV tiene comillas mal formadas cerca del carácter ${indice + 1}.`);
    } else {
      campo += caracter;
    }
  }

  if (entreComillas) throw new Error('El CSV termina con un campo entre comillas sin cerrar.');
  fila.push(campo);
  if (fila.some((valor) => valor.trim() !== '')) filas.push(fila);
  return filas;
}

function precioCsvValido(valor, numeroFila) {
  const precio = valor.trim();
  const formatoValido = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(precio);
  const normalizado = precio.replace(/,/g, '');
  if (!formatoValido || !Number.isFinite(Number(normalizado)) || Number(normalizado) < 0) {
    throw new Error(`La fila ${numeroFila} tiene un precio inválido.`);
  }
  return precio;
}

function normalizarImagen(valor, numeroFila) {
  const imagen = valor.trim();
  if (!imagen) return '';
  let url;
  try {
    url = new URL(imagen);
  } catch {
    throw new Error(`La fila ${numeroFila} tiene una imagen con URL inválida.`);
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error(`La fila ${numeroFila} debe usar una URL HTTP o HTTPS para la imagen.`);
  }
  return url.toString();
}

function parsearCatalogoCsv(contenido) {
  if (typeof contenido !== 'string' || !contenido.trim()) {
    throw new Error('El archivo CSV está vacío.');
  }

  const texto = contenido.replace(/^\uFEFF/, '');
  let filas;
  let encabezados;
  for (const delimitador of [',', ';']) {
    try {
      const candidatas = leerFilasCsv(texto, delimitador);
      const columnas = candidatas[0]?.map((valor) => valor.trim().toLowerCase());
      if (columnas && COLUMNAS_REQUERIDAS.every((columna) => columnas.includes(columna))) {
        filas = candidatas;
        encabezados = columnas;
        break;
      }
    } catch (error) {
      if (delimitador === ';') throw error;
    }
  }

  if (!filas) {
    throw new Error(`El CSV debe incluir las columnas: ${COLUMNAS_REQUERIDAS.join(', ')}.`);
  }
  if (encabezados.length !== COLUMNAS_REQUERIDAS.length) {
    throw new Error(`El CSV debe tener únicamente estas columnas: ${COLUMNAS_REQUERIDAS.join(', ')}.`);
  }

  const posiciones = Object.fromEntries(encabezados.map((nombre, indice) => [nombre, indice]));
  const productos = [];
  const ids = new Set();
  for (let indice = 1; indice < filas.length; indice += 1) {
    const numeroFila = indice + 1;
    const valores = filas[indice];
    if (valores.length !== encabezados.length) {
      throw new Error(`La fila ${numeroFila} tiene ${valores.length} columnas; se esperaban ${encabezados.length}.`);
    }

    const idTexto = valores[posiciones.id].trim();
    const id = Number(idTexto);
    if (!/^[1-9]\d*$/.test(idTexto) || !Number.isSafeInteger(id)) {
      throw new Error(`La fila ${numeroFila} tiene un ID inválido.`);
    }
    if (ids.has(id)) throw new Error(`El ID ${id} aparece más de una vez en el CSV.`);
    ids.add(id);

    const titulo = valores[posiciones.titulo].trim();
    if (!titulo) throw new Error(`La fila ${numeroFila} no tiene título.`);

    productos.push({
      id,
      titulo,
      imagen: normalizarImagen(valores[posiciones.imagen], numeroFila),
      precio: precioCsvValido(valores[posiciones.precio], numeroFila),
      categoria: valores[posiciones.categoria].trim(),
      orden: 0,
    });
    if (productos.length > MAX_FILAS_CATALOGO) {
      throw new Error(`El catálogo supera el máximo de ${MAX_FILAS_CATALOGO} productos por archivo.`);
    }
  }

  if (!productos.length) throw new Error('El CSV no contiene productos.');
  return productos;
}

module.exports = { parsearCatalogoCsv };
