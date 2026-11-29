import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'

const AdminPreferenciasContext = createContext(null)
const CLAVE_MOSTRAR_PRECIOS_ADMIN = 'mostrarPreciosAdmin'
const CLAVE_MOSTRAR_IDS_PRODUCTOS = 'mostrarIdsProductos'
const CLAVE_MODO_PEDIDO_PROVEEDOR = 'modoPedidoProveedor'

export function AdminPreferenciasProvider({ children }) {
  const [mostrarPreciosAdmin, setMostrarPreciosAdmin] = useState(true)
  const [mostrarIdsProductos, setMostrarIdsProductos] = useState(false)
  const [modoPedidoProveedor, setModoPedidoProveedor] = useState(false)
  const [cargandoPreferencias, setCargandoPreferencias] = useState(true)

  useEffect(() => {
    let activo = true
    Promise.all([
      AsyncStorage.getItem(CLAVE_MOSTRAR_PRECIOS_ADMIN),
      AsyncStorage.getItem(CLAVE_MOSTRAR_IDS_PRODUCTOS),
      AsyncStorage.getItem(CLAVE_MODO_PEDIDO_PROVEEDOR),
    ])
      .then(([preciosGuardados, idsGuardados, modoProveedorGuardado]) => {
        if (!activo) return
        if (preciosGuardados !== null) setMostrarPreciosAdmin(preciosGuardados === 'true')
        if (idsGuardados !== null) setMostrarIdsProductos(idsGuardados === 'true')
        if (modoProveedorGuardado !== null) setModoPedidoProveedor(modoProveedorGuardado === 'true')
      })
      .catch((error) => console.error('No se pudieron cargar las preferencias de administración:', error))
      .finally(() => {
        if (activo) setCargandoPreferencias(false)
      })
    return () => { activo = false }
  }, [])

  const alternarPreciosAdmin = useCallback(async () => {
    const siguiente = !mostrarPreciosAdmin
    await AsyncStorage.setItem(CLAVE_MOSTRAR_PRECIOS_ADMIN, String(siguiente))
    setMostrarPreciosAdmin(siguiente)
  }, [mostrarPreciosAdmin])

  const alternarIdsProductos = useCallback(async () => {
    const siguiente = !mostrarIdsProductos
    await AsyncStorage.setItem(CLAVE_MOSTRAR_IDS_PRODUCTOS, String(siguiente))
    setMostrarIdsProductos(siguiente)
  }, [mostrarIdsProductos])

  const alternarModoPedidoProveedor = useCallback(async () => {
    const siguiente = !modoPedidoProveedor
    await AsyncStorage.setItem(CLAVE_MODO_PEDIDO_PROVEEDOR, String(siguiente))
    setModoPedidoProveedor(siguiente)
  }, [modoPedidoProveedor])

  const value = useMemo(() => ({
    mostrarPreciosAdmin,
    mostrarIdsProductos,
    modoPedidoProveedor,
    cargandoPreferencias,
    alternarPreciosAdmin,
    alternarIdsProductos,
    alternarModoPedidoProveedor,
  }), [
    mostrarPreciosAdmin,
    mostrarIdsProductos,
    modoPedidoProveedor,
    cargandoPreferencias,
    alternarPreciosAdmin,
    alternarIdsProductos,
    alternarModoPedidoProveedor,
  ])

  return (
    <AdminPreferenciasContext.Provider value={value}>
      {children}
    </AdminPreferenciasContext.Provider>
  )
}

export function useAdminPreferencias() {
  const context = useContext(AdminPreferenciasContext)
  if (!context) {
    throw new Error('useAdminPreferencias debe utilizarse dentro de AdminPreferenciasProvider.')
  }
  return context
}
