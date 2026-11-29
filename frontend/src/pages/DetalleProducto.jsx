import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Container, Row, Col, Button } from 'react-bootstrap';
import { useQueryClient } from '@tanstack/react-query';
import { useCarritoStore as usarCarrito } from '../store/carritoStore';
import { obtenerPrecioFinal, formatearPrecio, parsearPrecio } from '../utils/preciosUtils';
import Swal from 'sweetalert2';
import { productQueryKey, useProducto } from '../hooks/useProductos';
import { useAdminConfigStore as usarAdminConfig } from '../store/adminConfigStore';
import { useAuth } from '../hooks/useAuth';
import { usePreciosConfig } from '../hooks/useConfiguracion';
import AdminProductoEditor from '../components/AdminProductoEditor';
import { eliminarProducto } from '../api/administracionProductos';
import { obtenerErrorApi } from '../api/products';

const DetalleProducto = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: producto, isLoading: loading, error } = useProducto(id);
  const { data: configuracionPrecios } = usePreciosConfig();
  const { agregarAlCarrito } = usarCarrito();
  const {
    mostrarPreciosAdmin,
    mostrarIdsProductos,
    modoPedidoProveedor,
  } = usarAdminConfig();
  const { isAdmin: esAdmin } = useAuth();
  const ocultarPrecios = esAdmin && modoPedidoProveedor;
  const [isDark, setIsDark] = useState(
    () => document.documentElement.getAttribute('data-theme') === 'dark',
  );
  const [indiceImagen, setIndiceImagen] = useState(0);
  const [editando, setEditando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [errorEliminacion, setErrorEliminacion] = useState('');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.getAttribute('data-theme') === 'dark');
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  const manejarAgregar = () => {
    agregarAlCarrito(producto);
    Swal.fire({
      icon: 'success',
      title: 'Producto agregado',
      text: `${producto.titulo} se agregó al carrito`,
      timer: 1500,
      showConfirmButton: false,
      background: '#1e1e1e',
      color: '#fff',
    });
  };

  const manejarEliminar = async () => {
    const confirmacion = await Swal.fire({
      title: '¿Eliminar producto?',
      text: 'Se eliminará de la base de datos. Si vuelve a aparecer en una importación futura, podrá cargarse nuevamente.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc3545',
      background: '#1e1e1e',
      color: '#fff',
    });
    if (!confirmacion.isConfirmed) return;

    setEliminando(true);
    setErrorEliminacion('');
    try {
      await eliminarProducto(producto.id);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: productQueryKey }),
        queryClient.invalidateQueries({ queryKey: ['productos-destacados'] }),
      ]);
      navigate('/', { replace: true });
    } catch (errorBorrado) {
      setErrorEliminacion(obtenerErrorApi(errorBorrado, 'No se pudo eliminar el producto.'));
    } finally {
      setEliminando(false);
    }
  };

  if (loading) {
    return <div className="text-center mt-5">Cargando...</div>;
  }

  if (error) {
    return <div className="text-center mt-5 text-danger" role="alert">No se pudo cargar el producto: {error.message}</div>;
  }

  if (!producto) {
    return (
      <div className="text-center mt-5">
        <h2>Producto no encontrado</h2>
        <Button variant="primary" onClick={() => navigate('/')}>
          Volver al inicio
        </Button>
      </div>
    );
  }

  // Calcular el precio ajustado
  const precioAjustadoNumero = obtenerPrecioFinal(producto, configuracionPrecios);
  const precioAjustado = formatearPrecio(precioAjustadoNumero);
  const precioProveedor = parsearPrecio(producto.precio);
  const ganancia = Math.max(0, precioAjustadoNumero - precioProveedor);
  const precioRegular = producto.enOferta
    ? obtenerPrecioFinal({ ...producto, precioFinal: null }, configuracionPrecios)
    : precioAjustadoNumero;
  const tieneDescuento = producto.enOferta && precioAjustadoNumero < precioRegular;
  const imagenes = producto.imagenes?.length ? producto.imagenes : producto.imagen ? [producto.imagen] : [];
  const imagenSeleccionada = imagenes[indiceImagen] || producto.imagen;

  return (
    <>
      <Container fluid className="p-0">
        <div style={{
          margin: '0 auto',
          minHeight: '100vh',
          padding: '1rem'
        }}>
          <div style={{
            backgroundColor: 'transparent',
            borderRadius: '10px',
            overflow: 'hidden',
            boxShadow: '0 0 10px rgba(0, 0, 0, 0.05)'
          }}>
            <Row className="g-0">
              <Col xs={12} lg={8}>
                <div className="product-image-container" style={{ 
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  alignItems: 'center',
                  padding: '1rem',
                  background: isDark ? '#1a1a1a' : 'white',
                  minHeight: '30vh'
                }}>
                  <img
                    src={imagenSeleccionada}
                    alt={`${producto.titulo}${imagenes.length > 1 ? `, foto ${indiceImagen + 1}` : ''}`}
                    style={{
                      width: '100%',
                      height: 'auto',
                      objectFit: 'contain',
                      maxHeight: '70vh'
                    }}
                  />
                  {imagenes.length > 1 && (
                    <div className="d-flex justify-content-center flex-wrap gap-2 mt-3">
                      {imagenes.map((imagen, indice) => (
                        <button
                          key={`${imagen}-${indice}`}
                          type="button"
                          aria-label={`Ver foto ${indice + 1}`}
                          aria-pressed={indiceImagen === indice}
                          onClick={() => setIndiceImagen(indice)}
                          style={{
                            width: 64,
                            height: 64,
                            padding: 3,
                            border: indiceImagen === indice ? '2px solid #198754' : '1px solid #aaa',
                            borderRadius: 6,
                            background: 'transparent',
                          }}
                        >
                          <img src={imagen} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </Col>
              <Col xs={12} lg={4}>
                <div className="product-details" style={{
                  padding: '1.5rem',
                  height: '100%',
                  background: isDark ? '#1a1a1a' : 'white'
                }}>
                  <h2 style={{
                    fontSize: 'clamp(1.3rem, 4vw, 1.8rem)',
                    fontWeight: '600',
                    marginBottom: '1.5rem',
                    textAlign: 'center',
                    color: isDark ? '#ffffff' : '#000000'
                  }}>{producto.titulo}</h2>
                  {esAdmin && (mostrarIdsProductos || modoPedidoProveedor) && (
                    <div className="text-center text-muted mb-3">
                      {producto.manual ? 'ID interno' : 'Código proveedor'}: {producto.id}
                    </div>
                  )}
                  {!ocultarPrecios && (
                    <div className="precio-container" style={{
                      marginBottom: '1.5rem',
                      position: 'relative',
                      padding: '1.5rem',
                      textAlign: 'center'
                    }}>
                      {esAdmin && mostrarPreciosAdmin && (
                        <div style={{ marginBottom: '4px' }}>
                          <div style={{ fontSize: '0.8rem', color: isDark ? 'rgba(150, 120, 200, 0.9)' : 'rgba(97, 68, 159, 0.52)' }}>
                            Proveedor: ${formatearPrecio(precioProveedor)}
                          </div>
                          <div style={{ fontSize: '0.8rem', color: isDark ? 'rgb(50, 200, 100)' : 'rgb(7, 56, 25)' }}>
                            Ganancia: ${formatearPrecio(ganancia)}
                          </div>
                        </div>
                      )}
                      <div style={{
                        fontSize: '0.9rem',
                        opacity: '0.8',
                        marginBottom: '4px',
                        color: isDark ? '#ffffff' : '#000000'
                      }}>
                        Precio:
                      </div>
                      {producto.enOferta && <div className="badge text-bg-danger mb-2">OFERTA</div>}
                      {tieneDescuento && (
                        <div style={{ textDecoration: 'line-through', color: '#888', fontSize: '1.2rem' }}>
                          ${formatearPrecio(precioRegular)}
                        </div>
                      )}
                      <div style={{
                        fontSize: 'clamp(2.5rem, 8vw, 3.5rem)',
                        fontWeight: '800',
                        color: '#00ff44'
                      }}>
                        ${precioAjustado}
                      </div>
                    </div>
                  )}

                  <div className="categoria-container" style={{
                    marginBottom: '1.5rem',
                    textAlign: 'center'
                  }}>
                    <h4 style={{ 
                      fontSize: '0.9rem',
                      opacity: '0.8',
                      marginBottom: '8px',
                      color: isDark ? '#ffffff' : '#000000'
                    }}>Categoría:</h4>
                    <p style={{
                      margin: '0',
                      padding: '8px 16px',
                      backgroundColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.2)',
                      color: isDark ? '#ffffff' : '#000000',
                      borderRadius: '20px',
                      display: 'inline-block',
                      fontSize: '0.9rem'
                    }}>{producto.categoria}</p>
                  </div>

                  <div className="d-grid gap-2">
                    <Button 
                      onClick={manejarAgregar}
                      size="lg"
                      className="boton-productos"
                      style={{
                        padding: '1rem',
                        fontSize: 'clamp(1rem, 4vw, 1.2rem)',
                        fontWeight: '600'
                      }}
                    >
                      Agregar al carrito
                    </Button>
                    <Button 
                      className="boton-productos"
                      onClick={() => navigate(-1)}
                      style={{
                        padding: '0.75rem',
                        fontSize: '0.9rem'
                      }}
                    >
                      Volver
                    </Button>
                  </div>
                  {esAdmin && (
                    <div className="d-grid gap-2 mt-3">
                      <Button
                        variant="outline-primary"
                        onClick={() => setEditando((actual) => !actual)}
                      >
                        {editando ? 'Cerrar edición' : 'Editar producto'}
                      </Button>
                      <Button
                        variant="outline-danger"
                        onClick={manejarEliminar}
                        disabled={eliminando}
                      >
                        {eliminando ? 'Eliminando...' : 'Eliminar producto'}
                      </Button>
                    </div>
                  )}
                  {errorEliminacion && (
                    <div className="alert alert-danger mt-2" role="alert">{errorEliminacion}</div>
                  )}
                </div>
              </Col>
            </Row>
          </div>
          {editando && esAdmin && <AdminProductoEditor producto={producto} />}
        </div>
        <style>
          {`
            /* Estilos para modo oscuro en desktop */
            [data-theme="dark"] .product-image-container {
              background-color: #1a1a1a !important;
            }
            
            [data-theme="dark"] .product-details {
              background-color: #1a1a1a !important;
              color: #ffffff !important;
            }
            
            [data-theme="dark"] .product-details h2 {
              color: #ffffff !important;
            }
            
            [data-theme="dark"] .product-details h4 {
              color: #ffffff !important;
            }
            
            [data-theme="dark"] .categoria-container p {
              background-color: rgba(255, 255, 255, 0.1) !important;
              color: #ffffff !important;
            }
            
            @media (max-width: 768px) {
              /* Eliminar todos los espacios y efectos visuales */
              .product-details {
                border: none !important;
                box-shadow: none !important;
                padding: 0 !important;
                background: transparent !important;
              }
              .product-image-container {
                padding: 0 !important;
                margin: 0 !important;
                min-height: auto !important;
              }
              .precio-container {
                border: none !important;
                margin: 0 !important;
                padding: 1rem !important;
                background: none !important;
                background-color: transparent !important;
                box-shadow: none !important;
                outline: none !important;
              }
              .precio-container * {
                border: none !important;
                box-shadow: none !important;
                outline: none !important;
                background: none !important;
              }
              .categoria-container {
                margin: 0 !important;
                padding: 1rem !important;
              }
              h2 {
                margin: 0 !important;
                padding: 1rem !important;
              }
              .d-grid {
                padding: 1rem !important;
              }
              
              /* Estilos específicos para modo claro */
              [data-theme="light"] .product-details,
              [data-theme="light"] .precio-container,
              [data-theme="light"] .precio-container * {
                background: none !important;
                background-color: transparent !important;
                border: none !important;
                box-shadow: none !important;
                outline: none !important;
              }
              
              /* Estilos específicos para modo oscuro */
              [data-theme="dark"] .product-details {
                background-color: rgba(0, 0, 0, 0.2) !important;
              }
              [data-theme="dark"] .product-image-container {
                background-color: rgba(0, 0, 0, 0.2) !important;
              }
              [data-theme="dark"] .categoria-container p {
                background-color: rgba(255, 255, 255, 0.05) !important;
              }
            }
          `}
        </style>
      </Container>
    </>
  );
};

export default DetalleProducto;