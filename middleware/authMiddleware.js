import jwt from 'jsonwebtoken';

const COOKIE_NAME = 'session_token';

const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutos
const ABSOLUTE_TIMEOUT_MS = 2 * 60 * 60 * 1000; // 2 horas

export function getSessionCookieOptions(maxAgeMs = IDLE_TIMEOUT_MS) {
    return {
        httpOnly: true,
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: maxAgeMs,
        path: '/',
    };
}

export default function authMiddleware(req, res, next) {
    const tokenFromCookie = req.cookies?.[COOKIE_NAME];

    const authorization = req.headers.authorization;

    const tokenFromHeader =
        authorization && authorization.startsWith('Bearer ')
            ? authorization.slice(7)
            : null;

    const token = tokenFromCookie || tokenFromHeader;

    if (!token) {
        return res.status(401).json({
            error: 'Debes iniciar sesión para continuar',
        });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const ahora = Date.now();

        const ultimaActividad = Number(decoded.lastActivity || 0);
        const inicioSesion = Number(decoded.sessionStartedAt || 0);

        // Validar existencia de los tiempos de sesión.
        if (!ultimaActividad || !inicioSesion) {
            res.clearCookie(COOKIE_NAME, { path: '/' });

            return res.status(401).json({
                error: 'Sesión inválida. Inicia sesión nuevamente.',
            });
        }

        // Validar inactividad.
        if (ahora - ultimaActividad >= IDLE_TIMEOUT_MS) {
            res.clearCookie(COOKIE_NAME, { path: '/' });

            return res.status(401).json({
                error: 'La sesión expiró por inactividad. Inicia sesión nuevamente.',
            });
        }

        // Validar duración absoluta.
        if (ahora - inicioSesion >= ABSOLUTE_TIMEOUT_MS) {
            res.clearCookie(COOKIE_NAME, { path: '/' });

            return res.status(401).json({
                error: 'La sesión alcanzó su duración máxima. Inicia sesión nuevamente.',
            });
        }

        // Calcular tiempo restante de la sesión absoluta.
        const tiempoRestanteAbsoluto =
            ABSOLUTE_TIMEOUT_MS - (ahora - inicioSesion);

        // Calcular expiración por inactividad.
        const tiempoRestanteInactividad =
            IDLE_TIMEOUT_MS;

        // El JWT renovado nunca podrá superar el límite absoluto.
        const tiempoValidez = Math.min(
            tiempoRestanteInactividad,
            tiempoRestanteAbsoluto
        );

        req.user = {
            userId: decoded.userId,
            role: decoded.role,
        };

        // Renovar sesión únicamente cuando se utiliza cookie.
        if (tokenFromCookie) {
            const nuevoToken = jwt.sign(
                {
                    userId: decoded.userId,
                    role: decoded.role,
                    lastActivity: ahora,
                    sessionStartedAt: inicioSesion,
                },
                process.env.JWT_SECRET,
                {
                    expiresIn: Math.max(
                        1,
                        Math.floor(tiempoValidez / 1000)
                    ),
                }
            );

            res.cookie(
                COOKIE_NAME,
                nuevoToken,
                getSessionCookieOptions(tiempoValidez)
            );
        }

        return next();

    } catch (error) {
        res.clearCookie(COOKIE_NAME, { path: '/' });

        return res.status(401).json({
            error: 'Token inválido o expirado. Inicia sesión nuevamente.',
        });
    }
}
