import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card } from 'react-bootstrap';
import { Link, useLocation } from 'react-router-dom';
import { useCarritoStore as usarCarrito } from '../store/carritoStore';
import { useAdminConfigStore as usarAdminConfig } from '../store/adminConfigStore';
import Swal from 'sweetalert2';
import { obtenerPrecioFinal, formatearPrecio, parsearPrecio } from '../utils/preciosUtils';
import { trackEvent } from '../api/analytics';
import { useAuth } from '../hooks/useAuth';

function calcularDesfaseProducto(productoId, intervaloMs) {
  const texto = String(productoId ?? '');
  let hash = 2166136261;
  for (let indice = 0; indice < texto.length; indice += 1) {
    hash = Math.imul(hash ^ texto.charCodeAt(indice), 16777619);
  }
  return (hash >>> 0) % intervaloMs;
}

const ProductCard = ({
  producto,
  configuracionPrecios,
  configuracionCarrusel,
  inicioCarrusel,
  cantidadVisible = 20,
}) => {
  const location = useLocation();
  const imagenes = useMemo(() => {
    const galeria = Array.isArray(producto.imagenes) ? producto.imagenes.filter(Boolean) : [];
    return galeria.length ? galeria : producto.imagen ? [producto.imagen] : [];
  }, [producto.imagen, producto.imagenes]);
  const intervaloSegundos = configuracionCarrusel?.mode === 'individual'
    ? configuracionCarrusel.productIntervals?.[String(producto.id)] ?? configuracionCarrusel.intervalSeconds
    : configuracionCarrusel?.intervalSeconds ?? 6;
  const tipoTransicion = configuracionCarrusel?.transition ?? 'fade';
  const duracionTransicionMs = configuracionCarrusel?.transitionDurationMs ?? 1200;
  const intervaloMs = Math.max(intervaloSegundos * 1000, duracionTransicionMs);
  const desfaseMs = configuracionCarrusel?.mode === 'individual'
    ? calcularDesfaseProducto(producto.id, intervaloMs)
    : 0;
  const firmaGaleria = imagenes.join('\u0000');
  const [faseCarrusel, setFaseCarrusel] = useState(0);
  const [transicionIniciada, setTransicionIniciada] = useState(false);
  const inicioPuntero = useRef(null);
  const cancelarClickSeleccion = useRef(false);
  const { agregarAlCarrito } = usarCarrito();
  const { mostrarPreciosAdmin, mostrarIdsProductos, modoPedidoProveedor } = usarAdminConfig();
  const { isAdmin: esAdmin } = useAuth();
  const ocultarPrecios = esAdmin && modoPedidoProveedor;

  useEffect(() => {
    const tiempoTranscurrido = Math.max(0, Date.now() - inicioCarrusel + desfaseMs);
    setFaseCarrusel(Math.floor(tiempoTranscurrido / intervaloMs));
    setTransicionIniciada(false);
    if (imagenes.length < 2) return undefined;

    let temporizador;
    const avanzarSincronizado = () => {
      const ahora = Date.now();
      const transcurrido = Math.max(0, ahora - inicioCarrusel + desfaseMs);
      setFaseCarrusel(Math.floor(transcurrido / intervaloMs));
      setTransicionIniciada(true);
      temporizador = setTimeout(
        avanzarSincronizado,
        intervaloMs - (transcurrido % intervaloMs),
      );
    };
    const transcurrido = Math.max(0, Date.now() - inicioCarrusel + desfaseMs);
    const demoraInicial = intervaloMs - (transcurrido % intervaloMs);
    temporizador = setTimeout(avanzarSincronizado, demoraInicial);
    return () => clearTimeout(temporizador);
  }, [desfaseMs, firmaGaleria, inicioCarrusel, intervaloMs, producto.id, imagenes.length]);

  // Calcular precios (base proveedor y ajustado)
  const precioProveedor = parsearPrecio(producto.precio);
  const precioAjustadoNumero = obtenerPrecioFinal(producto, configuracionPrecios);
  const precioAjustado = formatearPrecio(precioAjustadoNumero);
  const precioRegular = producto.enOferta
    ? obtenerPrecioFinal({ ...producto, precioFinal: null }, configuracionPrecios)
    : precioAjustadoNumero;
  const tieneDescuento = producto.enOferta && precioAjustadoNumero < precioRegular;
  const ganancia = Math.max(0, precioAjustadoNumero - precioProveedor);
  const indiceImagen = imagenes.length ? faseCarrusel % imagenes.length : 0;
  const indiceAnterior = imagenes.length
    ? (indiceImagen + imagenes.length - 1) % imagenes.length
    : 0;

  useEffect(() => {
    if (imagenes.length < 2) return undefined;
    const imagenSiguiente = new window.Image();
    imagenSiguiente.src = imagenes[(indiceImagen + 1) % imagenes.length];
    return () => {
      imagenSiguiente.onload = null;
      imagenSiguiente.onerror = null;
    };
  }, [firmaGaleria, imagenes, indiceImagen]);

  const manejarClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    agregarAlCarrito(producto);
    trackEvent('add_to_cart', {
      productId: producto.id,
      price: producto.precio,
      title: producto.titulo,
      categoria: producto.categoria,
    }).catch((error) => console.error('No se pudo registrar el evento del carrito:', error));

    Swal.fire({
      icon: 'success',
      title: 'Producto agregado',
      text: `"${producto.titulo}" se agregó al carrito`,
      timer: 1500,
      showConfirmButton: false,
      background: '#1e1e1e',
      color: '#fff',
      confirmButtonColor: '#3085d6'
    });
  };

  return (
      <Link
        to={`/producto/${producto.id}`}
        state={{ from: `${location.pathname}${location.search}` }}
        onClick={(evento) => {
          if (cancelarClickSeleccion.current) {
            cancelarClickSeleccion.current = false;
            evento.preventDefault();
            evento.stopPropagation();
            return;
          }
          sessionStorage.setItem('alebourg:product-list-scroll', String(window.scrollY));
          sessionStorage.setItem('alebourg:product-list-visible-count', String(cantidadVisible));
        }}
        className="product-card-link"
        draggable={false}
        onPointerDown={(evento) => {
          inicioPuntero.current = { x: evento.clientX, y: evento.clientY };
          cancelarClickSeleccion.current = false;
        }}
        onPointerUp={(evento) => {
          const inicio = inicioPuntero.current;
          if (!inicio) return;
          const distancia = Math.hypot(evento.clientX - inicio.x, evento.clientY - inicio.y);
          const seleccion = window.getSelection();
          cancelarClickSeleccion.current = distancia > 4
            && Boolean(seleccion && !seleccion.isCollapsed && seleccion.toString().trim());
          inicioPuntero.current = null;
        }}
        style={{ textDecoration: 'none', color: 'inherit' }}
      >
        <Card
          className='cardsEstilos'
          style={{
            height: '100%',
            cursor: 'pointer',
            width: '100%',
            maxWidth: '100%',
            overflow: 'hidden'
          }}
        >
          <div
            className="product-card-image-carousel"
            role="img"
            aria-label={`${producto.titulo}, foto ${indiceImagen + 1}`}
            style={{
              height: '200px',
            }}
          >
            {transicionIniciada && (
              <img
                key={`anterior-${faseCarrusel}`}
                src={imagenes[indiceAnterior]}
                alt=""
                aria-hidden="true"
                className={`product-card-image-layer product-card-image-out product-card-image-out-${tipoTransicion}`}
                style={{ animationDuration: `${duracionTransicionMs}ms` }}
              />
            )}
            <img
              key={`actual-${faseCarrusel}`}
              src={imagenes[indiceImagen]}
              alt={`${producto.titulo}, foto ${indiceImagen + 1}`}
              className={transicionIniciada
                ? `product-card-image-layer product-card-image-in product-card-image-in-${tipoTransicion}`
                : 'product-card-image-layer'}
              style={transicionIniciada
                ? { animationDuration: `${duracionTransicionMs}ms` }
                : undefined}
            />
          </div>
          <Card.Body className="product-card-body d-flex flex-column p-2">
            <Card.Title className="product-card-title mb-1 text-break">{producto.titulo}</Card.Title>
            {esAdmin && (mostrarIdsProductos || modoPedidoProveedor) && (
              <small className="text-muted mb-1">
                {producto.manual ? 'ID interno' : 'Código proveedor'}: {producto.id}
              </small>
            )}
            {!ocultarPrecios && (
              <div>
                {esAdmin && mostrarPreciosAdmin && (
                  <div style={{ marginBottom: '4px' }}>
                    <div style={{ fontSize: '0.8rem', color: 'rgba(97, 68, 159, 0.52)' }}>
                      Proveedor: ${formatearPrecio(precioProveedor)}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'rgb(7, 56, 25)' }}>
                      Ganancia: ${formatearPrecio(ganancia)}
                    </div>
                  </div>
                )}
                <div>Precio:</div>
                <div className="product-card-price-meta">
                  {producto.enOferta && <span className="badge text-bg-danger">OFERTA</span>}
                  {tieneDescuento && (
                    <small className="text-decoration-line-through text-secondary">
                      ${formatearPrecio(precioRegular)}
                    </small>
                  )}
                </div>
                <h4>${precioAjustado}</h4>
              </div>
            )}
            <Button
              onClick={manejarClick}
              className="boton-productos mt-2 w-100"
            >
              Agregar al carrito
            </Button>
          </Card.Body>
        </Card>
      </Link>
  );
};

export default ProductCard;
