let onUnauthorizedCallback = null;
let isHandlingUnauthorized = false;
let hasActiveSession = false;

export function configurarManejoSesion(callback) {
  onUnauthorizedCallback = callback;
}

export function resetearAlertaSesion() {
  isHandlingUnauthorized = false;
  hasActiveSession = true;
}

export function marcarSesionInactiva() {
  hasActiveSession = false;
  isHandlingUnauthorized = false;
}

export async function apiFetch(url, options = {}) {
  const headers = {
    ...(options.headers || {}),
  };

  const respuesta = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
  });

  if (
    respuesta.status === 401 &&
    hasActiveSession &&
    !isHandlingUnauthorized
  ) {
    isHandlingUnauthorized = true;
    hasActiveSession = false;

    if (onUnauthorizedCallback) {
      onUnauthorizedCallback();
    }
  }

  return respuesta;
}
