import { useState } from 'react';
import { Alert, Button, Card, Form, Spinner } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  importarCatalogoCsv,
  previsualizarImportacionCatalogo,
} from '../api/administracionProductos';
import { obtenerErrorApi } from '../api/products';
import { categoryQueryKey, productQueryKey } from '../hooks/useProductos';

const MAX_TAMANO_CSV = 3 * 1024 * 1024;

function ResumenImportacion({ resumen }) {
  return (
    <dl className="row mb-0">
      <dt className="col-sm-8">Productos en el CSV</dt>
      <dd className="col-sm-4">{resumen.total}</dd>
      <dt className="col-sm-8">Productos nuevos</dt>
      <dd className="col-sm-4">{resumen.added}</dd>
      <dt className="col-sm-8">Coincidencias del catálogo</dt>
      <dd className="col-sm-4">{resumen.updated}</dd>
      <dt className="col-sm-8">Personalizados que quedarán para revisar</dt>
      <dd className="col-sm-4">{resumen.pendingReviewIds?.length ?? resumen.reviewCount}</dd>
      <dt className="col-sm-8">Ausentes que se eliminarán por no tener ediciones ni marcas</dt>
      <dd className="col-sm-4">{resumen.deleted}</dd>
      <dt className="col-sm-8">Ausentes editados o destacados que se conservarán</dt>
      <dd className="col-sm-4">{resumen.preservedMissing}</dd>
    </dl>
  );
}

export default function AdminImportarCatalogo() {
  const queryClient = useQueryClient();
  const [archivo, setArchivo] = useState(null);
  const [contenidoCsv, setContenidoCsv] = useState('');
  const [preview, setPreview] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState('');
  const [procesando, setProcesando] = useState(false);

  async function seleccionarArchivo(evento) {
    const seleccionado = evento.target.files?.[0] || null;
    setArchivo(seleccionado);
    setContenidoCsv('');
    setPreview(null);
    setResultado(null);
    setError('');
    if (!seleccionado) return;
    if (!seleccionado.name.toLowerCase().endsWith('.csv')) {
      setError('Seleccioná un archivo con extensión .csv.');
      return;
    }
    if (seleccionado.size > MAX_TAMANO_CSV) {
      setError('El archivo no puede superar los 3 MB.');
      return;
    }
    try {
      setContenidoCsv(await seleccionado.text());
    } catch (errorLectura) {
      setError(obtenerErrorApi(errorLectura, 'No se pudo leer el archivo seleccionado.'));
    }
  }

  async function analizarArchivo(evento) {
    evento.preventDefault();
    if (!contenidoCsv || !archivo) {
      setError('Seleccioná un archivo CSV antes de analizarlo.');
      return;
    }
    setProcesando(true);
    setError('');
    setResultado(null);
    try {
      setPreview(await previsualizarImportacionCatalogo(contenidoCsv));
    } catch (errorPreview) {
      setPreview(null);
      setError(obtenerErrorApi(errorPreview, 'No se pudo validar el CSV.'));
    } finally {
      setProcesando(false);
    }
  }

  async function confirmarImportacion() {
    const confirmacion = window.confirm(
      `Se cargarán ${preview.total} productos. Se eliminarán ${preview.deleted} productos sin ediciones ni marcas administrativas; se conservarán ${preview.preservedMissing} productos ausentes editados o destacados. ¿Querés continuar?`,
    );
    if (!confirmacion) return;

    setProcesando(true);
    setError('');
    try {
      const importado = await importarCatalogoCsv(contenidoCsv);
      setResultado(importado);
      setPreview(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: productQueryKey }),
        queryClient.invalidateQueries({ queryKey: categoryQueryKey }),
        queryClient.invalidateQueries({ queryKey: ['productos-destacados'] }),
        queryClient.invalidateQueries({ queryKey: ['catalogo-importacion-revisiones'] }),
      ]);
    } catch (errorImportacion) {
      setError(obtenerErrorApi(errorImportacion, 'No se pudo completar la importación.'));
    } finally {
      setProcesando(false);
    }
  }

  return (
    <main className="container py-4" style={{ maxWidth: 850 }}>
      <h1 className="h2 mb-3">Importar catálogo del proveedor</h1>
      <p>
        Subí el CSV completo para reemplazar los datos importados. Los productos con
        ediciones manuales se conservan y aparecen en la bandeja de revisión.
      </p>
      <Card className="mb-4">
        <Card.Body>
          <Card.Title>Formato aceptado</Card.Title>
          <p className="mb-2">
            El archivo debe incluir exactamente las columnas <code>categoria,id,imagen,precio,titulo</code>,
            en cualquier orden. Se aceptan comas o punto y coma como separador; los valores
            con comas, como precios tipo <code>&quot;5,746 &quot;</code>, deben ir entre comillas.
          </p>
          <p className="mb-0">Codificación UTF-8; tamaño máximo 3 MB.</p>
        </Card.Body>
      </Card>

      {error && <Alert variant="danger" role="alert">{error}</Alert>}
      {resultado && (
        <Alert variant="success" role="status">
          <Alert.Heading>Importación completada</Alert.Heading>
          <ResumenImportacion resumen={resultado} />
          <div className="mt-2">
            <Link to="/admin/revisiones">Abrir bandeja de revisión</Link>
          </div>
        </Alert>
      )}

      <Form onSubmit={analizarArchivo}>
        <Form.Group className="mb-3">
          <Form.Label>Archivo CSV</Form.Label>
          <Form.Control type="file" accept=".csv,text/csv" onChange={seleccionarArchivo} />
        </Form.Group>
        <Button type="submit" variant="outline-primary" disabled={procesando || !contenidoCsv}>
          {procesando && <Spinner size="sm" className="me-2" />}
          Analizar archivo
        </Button>
      </Form>

      {preview && (
        <Card className="mt-4 border-warning">
          <Card.Body>
            <Card.Title>Confirmá el resultado antes de aplicar</Card.Title>
            <ResumenImportacion resumen={preview} />
            <p className="mt-3 mb-3">
              La importación se aplicará como un único lote. Las personalizaciones y galerías
              propias no se sobrescriben.
            </p>
            <Button variant="danger" onClick={confirmarImportacion} disabled={procesando}>
              Importar catálogo completo
            </Button>
          </Card.Body>
        </Card>
      )}
    </main>
  );
}
