import express from 'express';
import mongoose from 'mongoose';
import User from '../models/User.js';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import authMiddleware, {
    getSessionCookieOptions
} from '../middleware/authMiddleware.js';

const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET;
const COOKIE_NAME = 'session_token';
const LIMITE_POR_PAGINA_DEFECTO = 50;
const ROLES_VALIDOS = ['admin', 'usuario', 'deshabilitado'];

const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutos

if (!JWT_SECRET) {
    throw new Error('Falta configurar JWT_SECRET en el archivo .env');
}

const RUT_FORMATO_REGEX = /^\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]$/;

function escaparRegex(texto) {
    return String(texto).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function construirFiltroUsuarios(queryParams = {}) {
    const filtro = {};
    const { rut, fechaDesde, fechaHasta } = queryParams;

    if (rut !== undefined && String(rut).trim() !== '') {
        const rutLimpio = String(rut).trim().toUpperCase().replace(/\./g, '');
        const validacion = validarYNormalizarRut(String(rut).trim());

        if (validacion.valido) {
            filtro.rut = validacion.rutNormalizado;
        } else {
            filtro.rut = { $regex: escaparRegex(rutLimpio), $options: 'i' };
        }
    }

    const rangoFecha = {};
    if (fechaDesde && String(fechaDesde).trim() !== '') {
        const desde = new Date(`${String(fechaDesde).trim()}T00:00:00.000`);
        if (!Number.isNaN(desde.getTime())) {
            rangoFecha.$gte = desde;
        }
    }

    if (fechaHasta && String(fechaHasta).trim() !== '') {
        const hasta = new Date(`${String(fechaHasta).trim()}T23:59:59.999`);
        if (!Number.isNaN(hasta.getTime())) {
            rangoFecha.$lte = hasta;
        }
    }

    if (Object.keys(rangoFecha).length > 0) {
        filtro.createdAt = rangoFecha;
    }

    return filtro;
}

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

            if (!ROLES_VALIDOS.includes(rolFinal)) {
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
            const pageRaw = Number.parseInt(req.query.page, 10);
            const limitRaw = Number.parseInt(req.query.limit, 10);

            const page = Number.isInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1;
            const limit =
                Number.isInteger(limitRaw) && limitRaw > 0 && limitRaw <= 200
                    ? limitRaw
                    : LIMITE_POR_PAGINA_DEFECTO;

            const filtro = construirFiltroUsuarios(req.query);
            const skip = (page - 1) * limit;

            const [items, total] = await Promise.all([
                User.find(filtro)
                    .select('-password')
                    .populate('creadoPor', 'username')
                    .sort({ createdAt: -1, _id: -1 })
                    .skip(skip)
                    .limit(limit)
                    .lean(),
                User.countDocuments(filtro)
            ]);

            const totalPages = Math.max(1, Math.ceil(total / limit));

            return res.json({
                items,
                pagination: {
                    page,
                    limit,
                    total,
                    totalPages
                }
            });

        } catch (error) {
            console.error('Error al obtener la lista de usuarios:', error);

            return res.status(500).json({
                error: 'No se pudo obtener la lista de usuarios'
            });
        }
    }
);

// ============================================
// ACTUALIZAR PRIVILEGIOS / ROL DE USUARIO (SOLO ADMIN)
// ============================================

router.patch(
    '/admin/usuarios/:id/role',
    authMiddleware,
    adminMiddleware,
    async (req, res) => {
        try {
            const { id } = req.params;
            const { role } = req.body;

            if (!mongoose.Types.ObjectId.isValid(id)) {
                return res.status(400).json({
                    error: 'El identificador de usuario no es válido.'
                });
            }

            if (!ROLES_VALIDOS.includes(role)) {
                return res.status(400).json({
                    error: 'El rol seleccionado no es válido.'
                });
            }

            const usuarioActualizado = await User.findByIdAndUpdate(
                id,
                { role },
                { new: true, runValidators: true }
            )
                .select('-password')
                .populate('creadoPor', 'username')
                .lean();

            if (!usuarioActualizado) {
                return res.status(404).json({
                    error: 'Usuario no encontrado.'
                });
            }

            return res.json({
                message: 'Privilegios actualizados correctamente.',
                user: usuarioActualizado
            });
        } catch (error) {
            console.error('Error al actualizar rol de usuario:', error);

            return res.status(500).json({
                error: 'No se pudieron actualizar los privilegios del usuario.'
            });
        }
    }
);

export default router;
