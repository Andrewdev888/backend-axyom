const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const nodemailer = require('nodemailer');
const Joi = require('joi');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware
app.use(helmet());
app.use(cors({
    origin: process.env.FRONTEND_URL || '*',
    methods: ['GET', 'POST'],
    credentials: true
}));

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // limit each IP to 5 requests per windowMs
    message: 'Demasiadas solicitudes desde esta IP, intenta nuevamente en 15 minutos.'
});

app.use('/api/contact', limiter);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Validation schema
const contactSchema = Joi.object({
    name: Joi.string().min(2).max(100).required(),
    email: Joi.string().email().required(),
    subject: Joi.string().min(2).max(200).required(),
    message: Joi.string().min(10).max(2000).required()
});

// Email transporter configuration
const createTransporter = () => {
    if (process.env.EMAIL_SERVICE === 'gmail') {
        return nodemailer.createTransporter({
            service: 'gmail',
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS
            }
        });
    } else {
        // Alternative SMTP configuration
        return nodemailer.createTransporter({
            host: process.env.SMTP_HOST || 'smtp.gmail.com',
            port: process.env.SMTP_PORT || 587,
            secure: false,
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS
            }
        });
    }
};

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        service: 'Axyom Backend'
    });
});

// Contact form endpoint
app.post('/api/contact', async (req, res) => {
    try {
        // Validate request data
        const { error, value } = contactSchema.validate(req.body);

        if (error) {
            return res.status(400).json({
                success: false,
                message: 'Datos de formulario inválidos',
                errors: error.details.map(detail => detail.message)
            });
        }

        const { name, email, subject, message } = value;

        // Create email transporter
        const transporter = createTransporter();

        // Email options for admin notification
        const adminMailOptions = {
            from: process.env.EMAIL_USER,
            to: process.env.ADMIN_EMAIL || process.env.EMAIL_USER,
            subject: `[Axyom.py] Nuevo mensaje de contacto: ${subject}`,
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                    <h2 style="color: #00ff88;">Nuevo mensaje de contacto - Axyom.py</h2>
                    <div style="background: #f5f5f5; padding: 20px; border-radius: 8px;">
                        <p><strong>Nombre:</strong> ${name}</p>
                        <p><strong>Email:</strong> ${email}</p>
                        <p><strong>Asunto:</strong> ${subject}</p>
                        <p><strong>Mensaje:</strong></p>
                        <div style="background: white; padding: 15px; border-radius: 5px; margin-top: 10px;">
                            ${message.replace(/\n/g, '<br>')}
                        </div>
                    </div>
                    <p style="color: #666; font-size: 12px; margin-top: 20px;">
                        Enviado desde el formulario de contacto de Axyom.py - ${new Date().toLocaleString()}
                    </p>
                </div>
            `
        };

        // Email options for client confirmation
        const clientMailOptions = {
            from: process.env.EMAIL_USER,
            to: email,
            subject: 'Confirmación de mensaje recibido - Axyom.py',
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                    <h2 style="color: #00ff88;">¡Gracias por contactarnos!</h2>
                    <p>Hola ${name},</p>
                    <p>Hemos recibido tu mensaje y te contactaremos pronto. Aquí tienes una copia de tu consulta:</p>
                    <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
                        <p><strong>Asunto:</strong> ${subject}</p>
                        <p><strong>Mensaje:</strong></p>
                        <div style="background: white; padding: 15px; border-radius: 5px; margin-top: 10px;">
                            ${message.replace(/\n/g, '<br>')}
                        </div>
                    </div>
                    <p>Nos pondremos en contacto contigo lo antes posible.</p>
                    <p style="color: #00ff88;"><strong>Equipo Axyom.py</strong></p>
                    <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
                    <p style="color: #666; font-size: 12px;">
                        Axyom.py - Servicios Digitales y Ciberseguridad<br>
                        Este es un mensaje automático, no responder a este email.
                    </p>
                </div>
            `
        };

        // Send emails
        await transporter.sendMail(adminMailOptions);
        await transporter.sendMail(clientMailOptions);

        res.json({
            success: true,
            message: 'Mensaje enviado correctamente. Te contactaremos pronto.'
        });

    } catch (error) {
        console.error('Error sending email:', error);

        res.status(500).json({
            success: false,
            message: 'Error interno del servidor. Intenta nuevamente más tarde.'
        });
    }
});

// 404 handler
app.use('*', (req, res) => {
    res.status(404).json({
        success: false,
        message: 'Endpoint no encontrado'
    });
});

// Error handler
app.use((error, req, res, next) => {
    console.error('Unhandled error:', error);
    res.status(500).json({
        success: false,
        message: 'Error interno del servidor'
    });
});

app.listen(PORT, () => {
    console.log(`🚀 Servidor corriendo en puerto ${PORT}`);
    console.log(`📧 Email service: ${process.env.EMAIL_SERVICE || 'SMTP'}`);
    console.log(`🌐 Frontend URL: ${process.env.FRONTEND_URL || 'Any origin'}`);
});