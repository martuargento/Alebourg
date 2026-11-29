import { useCallback, useState } from 'react'
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import * as DocumentPicker from 'expo-document-picker'
import { File } from 'expo-file-system'
import { Boton, Cargando } from '../components/Controles'
import {
  importarCatalogoCsv,
  obtenerRevisionImportacion,
  previsualizarImportacionCatalogo,
} from '../api/administracionProductos'
import { obtenerErrorApi } from '../api/client'
import { useCatalogo } from '../context/CatalogoContext'
import { useAuth } from '../context/AuthContext'
import { useTema } from '../context/TemaContext'

const TAMANO_MAXIMO_CSV = 3 * 1024 * 1024

export default function AdminImportarCatalogoScreen({ navigation }) {
  const { colores } = useTema()
  const estilos = crearEstilos(colores)
  const { isAdmin, cargandoSesion } = useAuth()
  const { cargarCatalogo } = useCatalogo()
  const [archivo, setArchivo] = useState(null)
  const [contenidoCsv, setContenidoCsv] = useState('')
  const [preview, setPreview] = useState(null)
  const [resultado, setResultado] = useState(null)
  const [revision, setRevision] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [procesando, setProcesando] = useState(false)
  const [error, setError] = useState('')

  const cargarRevisiones = useCallback(async () => {
    const datos = await obtenerRevisionImportacion()
    setRevision(datos)
  }, [])

  useFocusEffect(useCallback(() => {
    if (!isAdmin) {
      setCargando(false)
      return undefined
    }
    let activo = true
    setCargando(true)
    setError('')
    obtenerRevisionImportacion()
      .then((datos) => { if (activo) setRevision(datos) })
      .catch((errorCarga) => {
        if (activo) setError(obtenerErrorApi(errorCarga, 'No se pudo cargar la bandeja de revisión.'))
      })
      .finally(() => { if (activo) setCargando(false) })
    return () => { activo = false }
  }, [isAdmin]))

  async function seleccionarArchivo() {
    setError('')
    try {
      const seleccion = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'application/csv', 'application/vnd.ms-excel'],
        copyToCacheDirectory: true,
        multiple: false,
      })
      if (seleccion.canceled) return
      const elegido = seleccion.assets[0]
      if (!elegido?.name.toLowerCase().endsWith('.csv')) {
        setError('Seleccioná un archivo con extensión .csv.')
        return
      }
      if (elegido.size != null && elegido.size > TAMANO_MAXIMO_CSV) {
        setError('El archivo no puede superar los 3 MB.')
        return
      }
      const texto = await new File(elegido.uri).text()
      setArchivo(elegido)
      setContenidoCsv(texto)
      setPreview(null)
      setResultado(null)
    } catch (errorArchivo) {
      setError(obtenerErrorApi(errorArchivo, 'No se pudo leer el archivo seleccionado.'))
    }
  }

  async function analizarArchivo() {
    if (!archivo || !contenidoCsv) {
      setError('Seleccioná un archivo CSV antes de analizarlo.')
      return
    }
    setProcesando(true)
    setError('')
    setResultado(null)
    try {
      setPreview(await previsualizarImportacionCatalogo(contenidoCsv))
    } catch (errorPreview) {
      setPreview(null)
      setError(obtenerErrorApi(errorPreview, 'No se pudo validar el CSV.'))
    } finally {
      setProcesando(false)
    }
  }

  function confirmarImportacion() {
    Alert.alert(
      'Confirmar importación',
      `Se cargarán ${preview.total} productos, se eliminarán ${preview.deleted} sin ediciones ni marcas y se conservarán ${preview.preservedMissing} productos ausentes editados o destacados. ¿Continuar?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Importar',
          style: 'destructive',
          onPress: async () => {
            setProcesando(true)
            setError('')
            try {
              const importado = await importarCatalogoCsv(contenidoCsv)
              setResultado(importado)
              setPreview(null)
              setArchivo(null)
              setContenidoCsv('')
              try {
                await Promise.all([cargarCatalogo(), cargarRevisiones()])
              } catch (errorRecarga) {
                setError(`La importación se completó, pero no se pudo actualizar la pantalla: ${obtenerErrorApi(errorRecarga)}`)
              }
            } catch (errorImportacion) {
              setError(obtenerErrorApi(errorImportacion, 'No se pudo completar la importación.'))
            } finally {
              setProcesando(false)
            }
          },
        },
      ],
    )
  }

  if (cargandoSesion || cargando) return <Cargando mensaje="Cargando administración..." />
  if (!isAdmin) {
    return (
      <View style={[estilos.pantalla, estilos.sinAcceso]}>
        <Text style={estilos.error}>Iniciá sesión como administrador para importar el catálogo.</Text>
        <Boton titulo="Volver" variante="secundario" onPress={() => navigation.goBack()} />
      </View>
    )
  }

  return (
    <ScrollView style={estilos.pantalla} contentContainerStyle={estilos.contenido}>
      <Text style={estilos.titulo}>Importar catálogo CSV</Text>
      <Text style={estilos.descripcion}>
        Usá el CSV completo del proveedor. Debe incluir categoria, id, imagen, precio y titulo;
        admite comas o punto y coma, codificación UTF-8 y hasta 3 MB.
      </Text>
      {!!error && <Text style={estilos.error}>{error}</Text>}
      <View style={estilos.tarjeta}>
        <Text style={estilos.subtitulo}>Archivo seleccionado</Text>
        <Text style={estilos.descripcion}>{archivo?.name || 'Ninguno'}</Text>
        <Boton titulo="Seleccionar CSV" variante="secundario" onPress={seleccionarArchivo} />
        <Boton
          titulo={procesando ? 'Analizando...' : 'Analizar archivo'}
          cargando={procesando}
          deshabilitado={!archivo || procesando}
          onPress={analizarArchivo}
        />
      </View>
      {preview && (
        <View style={estilos.tarjeta}>
          <Text style={estilos.subtitulo}>Resumen antes de importar</Text>
          <Text style={estilos.descripcion}>
            Productos: {preview.total}{'\n'}
            Nuevos: {preview.added}{'\n'}
            Coincidencias: {preview.updated}{'\n'}
            Para revisar: {preview.pendingReviewIds?.length ?? 0}{'\n'}
            Se eliminarán: {preview.deleted}{'\n'}
            Ausentes editados o destacados que se conservan: {preview.preservedMissing}
          </Text>
          <Boton
            titulo="Importar catálogo completo"
            variante="peligro"
            deshabilitado={procesando}
            onPress={confirmarImportacion}
          />
        </View>
      )}
      {resultado && (
        <View style={estilos.tarjeta}>
          <Text style={estilos.subtitulo}>Importación completada</Text>
          <Text style={estilos.descripcion}>
            {resultado.total} productos · {resultado.added} nuevos · {resultado.updated} actualizados ·
            {' '}{resultado.deleted} eliminados · {resultado.reviewCount} para revisar.
          </Text>
        </View>
      )}
      <View style={estilos.tarjeta}>
        <Text style={estilos.subtitulo}>Productos para revisar</Text>
        {revision?.ultimaImportacion?.uploadedAt && (
          <Text style={estilos.descripcion}>
            Última importación: {new Date(revision.ultimaImportacion.uploadedAt).toLocaleString()}
            {'\n'}{revision.ultimaImportacion.total} del archivo · {revision.ultimaImportacion.added} nuevos ·
            {' '}{revision.ultimaImportacion.deleted} eliminados ·
            {' '}{revision.ultimaImportacion.preservedMissing} ausentes conservados.
          </Text>
        )}
        {!revision?.productos?.length ? (
          <Text style={estilos.descripcion}>No hay productos pendientes.</Text>
        ) : (
          revision.productos.map((producto) => (
            <View key={producto.id} style={estilos.itemRevision}>
              <Text selectable style={estilos.nombreProducto}>{producto.titulo}</Text>
              <Text selectable style={estilos.descripcion}>
                Código: {producto.id} · Costo actual: {producto.precio || '—'}
              </Text>
              <Text style={estilos.descripcion}>
                {producto.datosImportados
                  ? `CSV: ${producto.datosImportados.precio} · ${producto.datosImportados.titulo}`
                  : 'El proveedor ya no lo incluyó'}
              </Text>
              <Text style={estilos.descripcion}>
                {[
                  producto.productoEliminadoImportacion && 'Ausente del último catálogo',
                  producto.masVendido && 'Más vendidos',
                  producto.enOferta && 'En oferta',
                  !producto.masVendido && !producto.enOferta && 'Personalizado',
                ].filter(Boolean).join(' · ')}
              </Text>
              <Boton
                titulo="Editar y revisar"
                variante="secundario"
                onPress={() => navigation.navigate('AdminProducto', { producto })}
              />
            </View>
          ))
        )}
      </View>
    </ScrollView>
  )
}

function crearEstilos(colores) {
  return StyleSheet.create({
    pantalla: { flex: 1, backgroundColor: colores.fondo },
    contenido: { flexGrow: 1, padding: 16, paddingBottom: 32, gap: 14 },
    tarjeta: {
      padding: 18,
      borderRadius: 16,
      backgroundColor: colores.superficie,
      borderWidth: 1,
      borderColor: colores.linea,
      gap: 10,
    },
    titulo: { color: colores.tinta, fontSize: 22, fontWeight: '800' },
    subtitulo: { color: colores.tinta, fontSize: 17, fontWeight: '700' },
    nombreProducto: { color: colores.tinta, fontSize: 15, fontWeight: '700' },
    descripcion: { color: colores.secundaria, fontSize: 14, lineHeight: 21 },
    error: { color: colores.error, fontSize: 14, lineHeight: 21 },
    sinAcceso: { justifyContent: 'center', padding: 20, gap: 16 },
    itemRevision: {
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: colores.linea,
      gap: 8,
    },
  })
}
