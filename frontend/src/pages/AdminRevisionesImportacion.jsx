import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Spinner, Table } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { obtenerRevisionImportacion } from '../api/administracionProductos';
import { obtenerErrorApi } from '../api/products';
import { productQueryKey } from '../hooks/useProductos';

const reviewQueryKey = ['catalogo-importacion-revisiones'];

export default function AdminRevisionesImportacion() {
  const queryClient = useQueryClient();
  const revision = useQuery({
    queryKey: reviewQueryKey,
    queryFn: obtenerRevisionImportacion,
  });

  async function actualizarDatos() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: reviewQueryKey }),
      queryClient.invalidateQueries({ queryKey: productQueryKey }),
    ]);
  }

  if (revision.isPending) {
    return <div className="container py-5 text-center" role="status">Cargando revisiones...</div>;
  }
  if (revision.error) {
    return (
      <main className="container py-4">
        <Alert variant="danger" role="alert">
          No se pudo cargar la bandeja. {obtenerErrorApi(revision.error, 'Intentá nuevamente.')}
        </Alert>
      </main>
    );
  }

  const { ultimaImportacion, productos } = revision.data;
  return (
    <main className="container py-4">
      <h1 className="h2 mb-3">Revisar productos personalizados</h1>
      <p>
        Comprobá el costo actual del proveedor en cada producto y guardá el valor correcto.
        Al terminar, marcá la revisión desde su editor.
      </p>
      {ultimaImportacion.uploadedAt && (
        <Card className="mb-4">
          <Card.Body>
            <Card.Title>Última importación</Card.Title>
            <p className="mb-2">
              {new Date(ultimaImportacion.uploadedAt).toLocaleString()}
            </p>
            <p className="mb-0">
              {ultimaImportacion.total} en el archivo · {ultimaImportacion.added} nuevos ·{' '}
              {ultimaImportacion.deleted} eliminados · {ultimaImportacion.preservedMissing} personalizados
              ausentes conservados.
            </p>
          </Card.Body>
        </Card>
      )}

      {productos.length === 0 ? (
        <Alert variant="success">No hay productos pendientes de revisión.</Alert>
      ) : (
        <Table responsive bordered hover>
          <thead>
            <tr>
              <th>Producto</th>
              <th>Precio/costo actual</th>
              <th>Dato del último CSV</th>
              <th>Estado</th>
              <th>Acción</th>
            </tr>
          </thead>
          <tbody>
            {productos.map((producto) => (
              <tr key={producto.id}>
                <td>
                  {producto.imagen && (
                    <img
                      src={producto.imagen}
                      alt=""
                      loading="lazy"
                      style={{ width: 56, height: 56, objectFit: 'contain', marginRight: 8 }}
                    />
                  )}
                  <Link
                    to={`/producto/${producto.id}`}
                    state={{ from: '/admin/revisiones' }}
                  >
                    {producto.titulo}
                  </Link>
                  <div className="small text-muted">ID {producto.id}</div>
                </td>
                <td>{producto.precio || '—'}</td>
                <td>
                  {producto.datosImportados
                    ? `${producto.datosImportados.precio} · ${producto.datosImportados.titulo}`
                    : 'El proveedor ya no lo incluyó'}
                </td>
                <td>
                  {[
                    producto.productoEliminadoImportacion && 'Ausente del último catálogo',
                    producto.masVendido && 'Más vendidos',
                    producto.enOferta && 'En oferta',
                    !producto.masVendido && !producto.enOferta && 'Personalizado',
                  ].filter(Boolean).join(' · ')}
                </td>
                <td>
                  <Button
                    as={Link}
                    to={`/producto/${producto.id}`}
                    state={{ from: '/admin/revisiones' }}
                    size="sm"
                    variant="outline-primary"
                  >
                    Revisar
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Button variant="outline-secondary" onClick={actualizarDatos} disabled={revision.isFetching}>
        {revision.isFetching && <Spinner size="sm" className="me-2" />}
        Actualizar lista
      </Button>
    </main>
  );
}
