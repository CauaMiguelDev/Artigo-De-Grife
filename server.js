const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// Configurar limites maiores para upload de imagens em base64
app.use(express.json({ limit: '50mb' }));
app.use(cors());

// Configurar o Express para confiar no proxy (essencial na Hostinger)
app.set('trust proxy', 1);

// ==========================================
// ROTA DO PAINEL ADMIN (DEVE VIR PRIMEIRO!)
// ==========================================
// Servir os arquivos estáticos compilados do painel admin
app.use('/admin', express.static(path.join(__dirname, 'admin/dist')));
app.use('/admin/img', express.static(path.join(__dirname, 'img')));

// Forçar o envio do index.html para qualquer rota dentro de /admin (SPA fallback)
app.get(['/admin', '/admin/*'], (req, res) => {
    res.sendFile(path.join(__dirname, 'admin/dist/index.html'));
});

// ==========================================
// ROTA DO SITE PRINCIPAL E APIS
// ==========================================
// Servir os arquivos estáticos do site principal (Loja)
app.use(express.static(__dirname));

// Middleware de Autenticação Admin
const authenticateAdmin = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader === 'Bearer ag_secure_access_token_123') {
        return next();
    }
    return res.status(401).json({ success: false, error: 'Não autorizado' });
};

// Rota de Upload de Imagens (Protegida)
app.post('/api/upload', authenticateAdmin, (req, res) => {
    try {
        const { filename, fileData } = req.body;
        const base64Data = fileData.replace(/^data:image\/\w+;base64,/, "");
        const buffer = Buffer.from(base64Data, 'base64');
        
        const ext = path.extname(filename) || '.png';
        const nameWithoutExt = path.basename(filename, ext).replace(/[^a-zA-Z0-9]/g, '_');
        const uniqueName = `${nameWithoutExt}_${Date.now()}${ext}`;
        
        const imgDir = path.join(__dirname, 'img');
        if (!fs.existsSync(imgDir)) {
            fs.mkdirSync(imgDir, { recursive: true });
        }
        
        const targetPath = path.join(imgDir, uniqueName);
        fs.writeFileSync(targetPath, buffer);
        
        res.json({ success: true, url: `img/${uniqueName}` });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ==========================================
// APIS DE PRODUTOS (GET: Público, POST: Admin)
// ==========================================
app.get('/api/products', (req, res) => {
    const dbPath = path.join(__dirname, 'catalog.json');
    if (fs.existsSync(dbPath)) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        res.sendFile(dbPath);
    } else {
        res.json([]);
    }
});

app.post('/api/products', authenticateAdmin, (req, res) => {
    const dbPath = path.join(__dirname, 'catalog.json');
    fs.writeFileSync(dbPath, JSON.stringify(req.body, null, 2));
    res.json({ success: true });
});

// ==========================================
// APIS DE PEDIDOS (GET: Admin, POST: Público/Admin)
// ==========================================
app.get('/api/orders', authenticateAdmin, (req, res) => {
    const dbPath = path.join(__dirname, 'orders.json');
    if (fs.existsSync(dbPath)) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        res.sendFile(dbPath);
    } else {
        res.json([]);
    }
});

app.post('/api/orders', (req, res) => {
    const dbPath = path.join(__dirname, 'orders.json');
    
    // Se for um array de pedidos, exige autenticação (admin salvando alterações)
    if (Array.isArray(req.body)) {
        return authenticateAdmin(req, res, () => {
            fs.writeFileSync(dbPath, JSON.stringify(req.body, null, 2));
            res.json({ success: true });
        });
    }
    
    // Se for um único pedido (cliente fazendo compra no site)
    try {
        let orders = [];
        if (fs.existsSync(dbPath)) {
            const content = fs.readFileSync(dbPath, 'utf8');
            try {
                orders = JSON.parse(content);
            } catch (e) {
                orders = [];
            }
        }
        if (!Array.isArray(orders)) orders = [];
        
        // Adiciona o novo pedido no início
        orders.unshift(req.body);
        fs.writeFileSync(dbPath, JSON.stringify(orders, null, 2));
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ==========================================
// APIS DE AVALIAÇÕES (GET: Público, POST: Público/Admin)
// ==========================================
app.get('/api/reviews', (req, res) => {
    const dbPath = path.join(__dirname, 'reviews.json');
    if (fs.existsSync(dbPath)) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        res.sendFile(dbPath);
    } else {
        res.json([]);
    }
});

app.post('/api/reviews', (req, res) => {
    const dbPath = path.join(__dirname, 'reviews.json');
    
    // Se for um array de avaliações, exige autenticação (admin editando/aprovando reviews)
    if (Array.isArray(req.body)) {
        return authenticateAdmin(req, res, () => {
            fs.writeFileSync(dbPath, JSON.stringify(req.body, null, 2));
            res.json({ success: true });
        });
    }
    
    // Se for uma única avaliação (cliente postando avaliação no site)
    try {
        let reviews = [];
        if (fs.existsSync(dbPath)) {
            const content = fs.readFileSync(dbPath, 'utf8');
            try {
                reviews = JSON.parse(content);
            } catch (e) {
                reviews = [];
            }
        }
        if (!Array.isArray(reviews)) reviews = [];
        
        reviews.push(req.body);
        fs.writeFileSync(dbPath, JSON.stringify(reviews, null, 2));
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ==========================================
// APIS DE MENSAGENS (GET: Admin, POST: Público/Admin)
// ==========================================
app.get('/api/messages', authenticateAdmin, (req, res) => {
    const dbPath = path.join(__dirname, 'messages.json');
    if (fs.existsSync(dbPath)) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        res.sendFile(dbPath);
    } else {
        res.json([]);
    }
});

app.post('/api/messages', (req, res) => {
    const dbPath = path.join(__dirname, 'messages.json');
    
    // Se for um array de mensagens, exige autenticação (admin gerenciando mensagens)
    if (Array.isArray(req.body)) {
        return authenticateAdmin(req, res, () => {
            fs.writeFileSync(dbPath, JSON.stringify(req.body, null, 2));
            res.json({ success: true });
        });
    }
    
    // Se for uma única mensagem (cliente enviando formulário de contato)
    try {
        let messages = [];
        if (fs.existsSync(dbPath)) {
            const content = fs.readFileSync(dbPath, 'utf8');
            try {
                messages = JSON.parse(content);
            } catch (e) {
                messages = [];
            }
        }
        if (!Array.isArray(messages)) messages = [];
        
        messages.push(req.body);
        fs.writeFileSync(dbPath, JSON.stringify(messages, null, 2));
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
    console.log(`Loja: http://localhost:${PORT}`);
    console.log(`Admin: http://localhost:${PORT}/admin`);
});
