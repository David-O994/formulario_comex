
import express from 'express';
import User from '../models/User.js';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import authMiddleware, {
    getSessionCookieOptions
} from '../middleware/authMiddleware.js';

const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET;
const COOKIE_NAME = 'session_token';

const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutos

if (!JWT_SECRET) {
    throw new Error('Falta configurar JWT_SECRET en el archivo .env');
}

const RUT_FORMATO_REGEX = /^\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]$/;

// ============================================
// VALIDACIÓN DE RUT
// ============================================

function calcularDigitoVerificador(cuerpoNumerico) {
    let suma = 0;
    let multiplicador = 2;

    for (let i = cuerpoNumerico.length - 1; i >= 0; i -= 1) {
        suma += Number(cuerpoNumerico[i]) * multiplicador;
        multiplicador = multiplicador === 7 ? 2 : multiplicador + 1;
    }

    const resto = 11 - (suma % 11);

    if (resto === 11) return '0';
    if (resto === 10) return 'K';

    return String(resto);
}

function validarYNormalizarRut(rutInput) {
    if (typeof rutInput !== 'string') {
        return {
            valido: false,
            error: 'El RUT es obligatorio.'
        };
    }

    const limpio = rutInput.trim().toUpperCase();

    if (!RUT_FORMATO_REGEX.test(limpio)) {
        return {
            valido: false,
            error: 'El formato del RUT no es válido (ej: 12.345.678-5 o 12345678-5).'
        };
    }

    const [cuerpoConPuntos, dvIngresado] = limpio.split('-');
    const cuerpoLimpio = cuerpoConPuntos.replace(/\./g, '');
    const dvCalculado = calcularDigitoVerificador(cuerpoLimpio);

    if (dvCalculado !== dvIngresado) {
        return {
            valido: false,
            error: 'El dígito verificador del RUT no es válido.'
        };
    }

    return {
        valido: true,
        rutNormalizado: `${cuerpoLimpio}-${dvIngresado}`
    };
}

// ============================================
// MIDDLEWARE DE ADMINISTRADOR
// ============================================

function adminMiddleware(req, res, next) {
    if (req.user?.role !== 'admin') {
        return res.status(403).json({
            error: 'No tienes permisos para realizar esta acción'
        });
    }

    next();
}

// ============================================
// REGISTRO DE USUARIOS
// ============================================

router.post(
    '/register',
    authMiddleware,
    adminMiddleware,
    async (req, res) => {
        try {
            const { rut, username, password, role } = req.body;

            const validacionRut = validarYNormalizarRut(rut);

            if (!validacionRut.valido) {
                return res.status(400).json({
                    error: validacionRut.error
                });
            }

            if (
                typeof username !== 'string' ||
                !username.trim() ||
                typeof password !== 'string' ||
                !password
            ) {
                return res.status(400).json({
                    error: 'RUT, usuario y contraseña son obligatorios'
                });
            }

            const nombreUsuario = username.trim();

            if (nombreUsuario.length > 50 || password.length > 50) {
                return res.status(400).json({
                    error: 'El nombre de usuario y la contraseña no pueden superar los 50 caracteres.'
                });
            }

            const usernameRegex = /^[\p{L}\s]+$/u;

            if (!usernameRegex.test(nombreUsuario)) {
                return res.status(400).json({
                    error: 'El nombre de usuario no puede contener números ni símbolos.'
                });
            }

            const passwordRegex = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s])\S{12,}$/;

            if (!passwordRegex.test(password)) {
                return res.status(400).json({
                    error: 'La contraseña debe tener al menos 12 caracteres, una mayúscula, un número y un carácter especial.'
                });
            }

            const rolFinal = role || 'usuario';

            if (!['admin', 'usuario'].includes(rolFinal)) {
                return res.status(400).json({
                    error: 'El rol seleccionado no es válido.'
                });
            }

            const rutExistente = await User.findOne({
                rut: validacionRut.rutNormalizado
            });

            if (rutExistente) {
                return res.status(409).json({
                    error: 'Ese RUT ya está registrado'
                });
            }

            const usuarioExistente = await User.findOne({
                username: nombreUsuario
            });

            if (usuarioExistente) {
                return res.status(409).json({
                    error: 'Ese nombre de usuario ya existe'
                });
            }

            const creadorId =
                req.user?.userId ||
                req.user?._id ||
                req.user?.id ||
                null;

            const user = new User({
                rut: validacionRut.rutNormalizado,
                username: nombreUsuario,
                password,
                role: rolFinal,
                creadoPor: creadorId
            });

            await user.save();

            return res.status(201).json({
                message: 'Usuario creado correctamente',
                user: {
                    id: user._id,
                    rut: user.rut,
                    username: user.username,
                    role: user.role,
                    creadoPor: user.creadoPor
                }
            });

        } catch (error) {
            console.error('Error al registrar usuario:', error);

            if (error.code === 11000) {
                const campoDuplicado = error.keyPattern?.rut
                    ? 'Ese RUT ya está registrado'
                    : 'Ese nombre de usuario ya existe';

                return res.status(409).json({
                    error: campoDuplicado
                });
            }

            return res.status(500).json({
                error: 'No se pudo crear el usuario'
            });
        }
    }
);

// ============================================
// INICIO DE SESIÓN
// ============================================

router.post('/login', async (req, res) => {
    try {
        const { rut, password } = req.body;

        if (
            typeof rut !== 'string' ||
            typeof password !== 'string' ||
            !rut.trim() ||
            !password
        ) {
            return res.status(400).json({
                error: 'RUT y contraseña son obligatorios'
            });
        }

        const validacionRut = validarYNormalizarRut(rut);

        if (!validacionRut.valido) {
            return res.status(400).json({
                error: validacionRut.error
            });
        }

        const user = await User.findOne({
            rut: validacionRut.rutNormalizado
        });

        if (!user) {
            return res.status(401).json({
                error: 'Credenciales incorrectas'
            });
        }

        const coincide = await bcrypt.compare(password, user.password);

        if (!coincide) {
            return res.status(401).json({
                error: 'Credenciales incorrectas'
            });
        }

        const ahora = Date.now();

        const token = jwt.sign(
            {
                userId: user._id.toString(),
                role: user.role,
                lastActivity: ahora,
                sessionStartedAt: ahora
            },
            JWT_SECRET,
            { expiresIn: '2h' }
        );

        res.cookie(
            COOKIE_NAME,
            token,
            getSessionCookieOptions(IDLE_TIMEOUT_MS)
        );

        return res.json({
            message: 'Login exitoso',
            user: {
                id: user._id,
                rut: user.rut,
                username: user.username,
                role: user.role
            }
        });

    } catch (error) {
        console.error('Error al iniciar sesión:', error);

        return res.status(500).json({
            error: 'Error interno al iniciar sesión'
        });
    }
});

// ============================================
// CERRAR SESIÓN
// ============================================

router.post('/logout', (req, res) => {
    res.clearCookie(
        COOKIE_NAME,
        getSessionCookieOptions()
    );

    return res.json({
        message: 'Sesión cerrada correctamente'
    });
});

// ============================================
// VERIFICAR SESIÓN ACTIVA
// ============================================

router.get('/me', authMiddleware, async (req, res) => {
    try {
        const usuario = await User.findById(req.user.userId)
            .select('-password');

        if (!usuario) {
            res.clearCookie(
                COOKIE_NAME,
                getSessionCookieOptions()
            );

            return res.status(401).json({
                error: 'Sesión no válida'
            });
        }

        return res.json({
            user: {
                id: usuario._id,
                rut: usuario.rut,
                username: usuario.username,
                role: usuario.role
            }
        });

    } catch (error) {
        console.error('Error al verificar sesión:', error);

        return res.status(500).json({
            error: 'Error al verificar sesión'
        });
    }
});

// ============================================
// LISTAR USUARIOS (SOLO ADMIN)
// ============================================

router.get(
    '/admin/usuarios',
    authMiddleware,
    adminMiddleware,
    async (req, res) => {
        try {
            const usuarios = await User.find({})
                .select('-password')
                .populate('creadoPor', 'username')
                .sort({ createdAt: -1 });

            return res.json(usuarios);

        } catch (error) {
            console.error('Error al obtener la lista de usuarios:', error);

            return res.status(500).json({
                error: 'No se pudo obtener la lista de usuarios'
            });
        }
    }
);

export default router;
