const express = require('express');
const cors = require('cors');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = 3000;
const JWT_SECRET = 'votre_secret_tres_long_et_securise_2026';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Database
const db = new sqlite3.Database('./gestion_spa.db');

// Création des tables
db.serialize(() => {
    // Table utilisateurs (basée sur les sections)
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        section_nom TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS sections (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nom TEXT NOT NULL,
        user_id INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id),
        UNIQUE(nom, user_id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS operations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nom TEXT NOT NULL,
        description TEXT,
        user_id INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS employes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nom_famille TEXT NOT NULL,
        prenom TEXT NOT NULL,
        telephone TEXT,
        localite TEXT,
        operation_id INTEGER,
        user_id INTEGER NOT NULL,
        FOREIGN KEY (operation_id) REFERENCES operations(id),
        FOREIGN KEY (user_id) REFERENCES users(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS affectations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        employe_id INTEGER NOT NULL,
        date TEXT NOT NULL,
        present INTEGER DEFAULT 0,
        mission TEXT,
        motif TEXT,
        localite TEXT,
        section_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        FOREIGN KEY (employe_id) REFERENCES employes(id),
        FOREIGN KEY (section_id) REFERENCES sections(id),
        FOREIGN KEY (user_id) REFERENCES users(id),
        UNIQUE(employe_id, date, section_id, user_id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS historique_spa (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL,
        section_id INTEGER NOT NULL,
        contenu TEXT NOT NULL,
        format TEXT DEFAULT 'txt',
        user_id INTEGER NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (section_id) REFERENCES sections(id),
        FOREIGN KEY (user_id) REFERENCES users(id)
    )`);
});

// ==================== MIDDLEWARE AUTH ====================
const verifyToken = (req, res, next) => {
    const token = req.headers['authorization']?.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ error: 'Token requis' });
    }
    
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.userId = decoded.id;
        req.sectionNom = decoded.sectionNom;
        next();
    } catch (error) {
        return res.status(401).json({ error: 'Token invalide' });
    }
};

// ==================== AUTHENTIFICATION ====================
app.post('/api/register', (req, res) => {
    const { section_nom, password } = req.body;
    
    if (!section_nom || !password) {
        return res.status(400).json({ error: 'Nom de section et mot de passe requis' });
    }
    
    // Hasher le mot de passe
    const hashedPassword = bcrypt.hashSync(password, 10);
    
    db.run(
        'INSERT INTO users (section_nom, password) VALUES (?, ?)',
        [section_nom, hashedPassword],
        function(err) {
            if (err) {
                if (err.message.includes('UNIQUE')) {
                    return res.status(409).json({ error: 'Cette section existe déjà' });
                }
                return res.status(500).json({ error: err.message });
            }
            
            // Créer une section par défaut avec le même nom
            db.run(
                'INSERT INTO sections (nom, user_id) VALUES (?, ?)',
                [section_nom, this.lastID],
                (err2) => {
                    if (err2) {
                        console.log('Erreur création section par défaut:', err2);
                    }
                }
            );
            
            const token = jwt.sign(
                { id: this.lastID, section_nom }, 
                JWT_SECRET, 
                { expiresIn: '30d' }
            );
            
            res.json({ 
                id: this.lastID, 
                section_nom, 
                token,
                message: 'Inscription réussie' 
            });
        }
    );
});

app.post('/api/login', (req, res) => {
    const { section_nom, password } = req.body;
    
    if (!section_nom || !password) {
        return res.status(400).json({ error: 'Nom de section et mot de passe requis' });
    }
    
    db.get('SELECT * FROM users WHERE section_nom = ?', [section_nom], (err, user) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!user) return res.status(404).json({ error: 'Section non trouvée' });
        
        const validPassword = bcrypt.compareSync(password, user.password);
        if (!validPassword) {
            return res.status(401).json({ error: 'Mot de passe incorrect' });
        }
        
        const token = jwt.sign(
            { id: user.id, section_nom: user.section_nom }, 
            JWT_SECRET, 
            { expiresIn: '30d' }
        );
        
        res.json({
            id: user.id,
            section_nom: user.section_nom,
            token
        });
    });
});

// ==================== SECTIONS ====================
app.get('/api/sections', verifyToken, (req, res) => {
    db.all(
        'SELECT * FROM sections WHERE user_id = ? ORDER BY nom', 
        [req.userId], 
        (err, rows) => {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json(rows);
        }
    );
});

app.post('/api/sections', verifyToken, (req, res) => {
    const { nom } = req.body;
    if (!nom) {
        res.status(400).json({ error: 'Le nom est requis' });
        return;
    }
    db.run(
        'INSERT INTO sections (nom, user_id) VALUES (?, ?)', 
        [nom, req.userId], 
        function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ id: this.lastID, nom });
        }
    );
});

app.put('/api/sections/:id', verifyToken, (req, res) => {
    const { nom } = req.body;
    const { id } = req.params;
    db.run(
        'UPDATE sections SET nom = ? WHERE id = ? AND user_id = ?', 
        [nom, id, req.userId], 
        function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ id, nom });
        }
    );
});

app.delete('/api/sections/:id', verifyToken, (req, res) => {
    const { id } = req.params;
    db.run(
        'DELETE FROM sections WHERE id = ? AND user_id = ?', 
        [id, req.userId], 
        function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ message: 'Section supprimée' });
        }
    );
});

// ==================== OPERATIONS ====================
app.get('/api/operations', verifyToken, (req, res) => {
    db.all(
        'SELECT * FROM operations WHERE user_id = ? ORDER BY nom', 
        [req.userId], 
        (err, rows) => {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json(rows);
        }
    );
});

app.post('/api/operations', verifyToken, (req, res) => {
    const { nom, description } = req.body;
    if (!nom) {
        res.status(400).json({ error: 'Le nom est requis' });
        return;
    }
    db.run(
        'INSERT INTO operations (nom, description, user_id) VALUES (?, ?, ?)', 
        [nom, description || '', req.userId], 
        function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ id: this.lastID, nom, description });
        }
    );
});

app.put('/api/operations/:id', verifyToken, (req, res) => {
    const { nom, description } = req.body;
    const { id } = req.params;
    db.run(
        'UPDATE operations SET nom = ?, description = ? WHERE id = ? AND user_id = ?', 
        [nom, description || '', id, req.userId], 
        function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ id, nom, description });
        }
    );
});

app.delete('/api/operations/:id', verifyToken, (req, res) => {
    const { id } = req.params;
    db.run(
        'DELETE FROM operations WHERE id = ? AND user_id = ?', 
        [id, req.userId], 
        function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ message: 'Opération supprimée' });
        }
    );
});

// ==================== EMPLOYES ====================
app.get('/api/employes', verifyToken, (req, res) => {
    const { operation_id } = req.query;
    let query = `SELECT e.*, o.nom as operation_nom 
                 FROM employes e 
                 LEFT JOIN operations o ON e.operation_id = o.id
                 WHERE e.user_id = ?`;
    let params = [req.userId];
    
    if (operation_id) {
        query += ' AND e.operation_id = ?';
        params.push(operation_id);
    }
    
    query += ' ORDER BY e.nom_famille, e.prenom';
    
    db.all(query, params, (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

app.post('/api/employes', verifyToken, (req, res) => {
    const { nom_famille, prenom, telephone, localite, operation_id } = req.body;
    if (!nom_famille || !prenom) {
        res.status(400).json({ error: 'Nom et prénom requis' });
        return;
    }
    db.run(
        'INSERT INTO employes (nom_famille, prenom, telephone, localite, operation_id, user_id) VALUES (?, ?, ?, ?, ?, ?)',
        [nom_famille.toUpperCase(), prenom, telephone || '', localite || '', operation_id || null, req.userId],
        function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ id: this.lastID, nom_famille, prenom, telephone, localite, operation_id });
        }
    );
});

app.put('/api/employes/:id', verifyToken, (req, res) => {
    const { nom_famille, prenom, telephone, localite, operation_id } = req.body;
    const { id } = req.params;
    db.run(
        'UPDATE employes SET nom_famille = ?, prenom = ?, telephone = ?, localite = ?, operation_id = ? WHERE id = ? AND user_id = ?',
        [nom_famille.toUpperCase(), prenom, telephone || '', localite || '', operation_id || null, id, req.userId],
        function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ id, nom_famille, prenom, telephone, localite, operation_id });
        }
    );
});

app.delete('/api/employes/:id', verifyToken, (req, res) => {
    const { id } = req.params;
    db.run('DELETE FROM affectations WHERE employe_id = ? AND user_id = ?', [id, req.userId], (err) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        db.run('DELETE FROM employes WHERE id = ? AND user_id = ?', [id, req.userId], function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ message: 'Employé supprimé' });
        });
    });
});

// ==================== PRESENCES ====================
app.get('/api/presences', verifyToken, (req, res) => {
    const { date, section_id, operation_id } = req.query;
    
    if (!date || !section_id) {
        res.status(400).json({ error: 'Date et section requis' });
        return;
    }
    
    let query = `
        SELECT e.id, e.nom_famille, e.prenom, o.nom as operation, 
               e.telephone, e.localite, a.present, a.mission, a.motif,
               a.id as affectation_id
        FROM employes e
        LEFT JOIN operations o ON e.operation_id = o.id
        LEFT JOIN affectations a ON e.id = a.employe_id 
            AND a.date = ? 
            AND a.section_id = ?
            AND a.user_id = ?
        WHERE e.user_id = ?
    `;
    let params = [date, section_id, req.userId, req.userId];
    
    if (operation_id) {
        query += ' AND e.operation_id = ?';
        params.push(operation_id);
    }
    
    query += ' ORDER BY e.nom_famille, e.prenom';
    
    db.all(query, params, (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

app.post('/api/presences', verifyToken, (req, res) => {
    const { employe_id, date, section_id, present, mission, motif, localite } = req.body;
    
    db.get(
        'SELECT id FROM affectations WHERE employe_id = ? AND date = ? AND section_id = ? AND user_id = ?',
        [employe_id, date, section_id, req.userId],
        (err, row) => {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            
            if (row) {
                db.run(
                    'UPDATE affectations SET present = ?, mission = ?, motif = ?, localite = ? WHERE id = ?',
                    [present ? 1 : 0, mission || '', motif || '', localite || '', row.id],
                    function(err) {
                        if (err) {
                            res.status(500).json({ error: err.message });
                            return;
                        }
                        res.json({ id: row.id, employe_id, date, present, mission, motif, localite });
                    }
                );
            } else {
                db.run(
                    'INSERT INTO affectations (employe_id, date, present, mission, motif, localite, section_id, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                    [employe_id, date, present ? 1 : 0, mission || '', motif || '', localite || '', section_id, req.userId],
                    function(err) {
                        if (err) {
                            res.status(500).json({ error: err.message });
                            return;
                        }
                        res.json({ id: this.lastID, employe_id, date, present, mission, motif, localite });
                    }
                );
            }
        }
    );
});

app.post('/api/presences/mark-all', verifyToken, (req, res) => {
    const { date, section_id, present } = req.body;
    
    db.all('SELECT id FROM employes WHERE user_id = ?', [req.userId], (err, employes) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        
        let completed = 0;
        employes.forEach(emp => {
            db.get(
                'SELECT id FROM affectations WHERE employe_id = ? AND date = ? AND section_id = ? AND user_id = ?',
                [emp.id, date, section_id, req.userId],
                (err, row) => {
                    if (row) {
                        db.run(
                            'UPDATE affectations SET present = ? WHERE id = ?',
                            [present ? 1 : 0, row.id],
                            (err) => {
                                completed++;
                                if (completed === employes.length) {
                                    res.json({ success: true, count: completed });
                                }
                            }
                        );
                    } else {
                        db.run(
                            'INSERT INTO affectations (employe_id, date, present, section_id, user_id) VALUES (?, ?, ?, ?, ?)',
                            [emp.id, date, present ? 1 : 0, section_id, req.userId],
                            (err) => {
                                completed++;
                                if (completed === employes.length) {
                                    res.json({ success: true, count: completed });
                                }
                            }
                        );
                    }
                }
            );
        });
        
        if (employes.length === 0) {
            res.json({ success: true, count: 0 });
        }
    });
});

// ==================== STATS ====================
app.get('/api/stats', verifyToken, (req, res) => {
    const { date, section_id } = req.query;
    
    db.get('SELECT COUNT(*) as total FROM employes WHERE user_id = ?', [req.userId], (err, totalRow) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        
        db.get(
            'SELECT COUNT(*) as presents FROM affectations WHERE date = ? AND section_id = ? AND user_id = ? AND present = 1',
            [date, section_id, req.userId],
            (err, presentRow) => {
                if (err) {
                    res.status(500).json({ error: err.message });
                    return;
                }
                
                const total = totalRow.total;
                const presents = presentRow.presents || 0;
                const absents = total - presents;
                const taux = total > 0 ? (presents / total * 100).toFixed(1) : 0;
                
                db.all(`
                    SELECT o.nom, COUNT(e.id) as total,
                           SUM(CASE WHEN a.present = 1 THEN 1 ELSE 0 END) as presents
                    FROM operations o
                    LEFT JOIN employes e ON o.id = e.operation_id AND e.user_id = ?
                    LEFT JOIN affectations a ON e.id = a.employe_id 
                        AND a.date = ? 
                        AND a.section_id = ?
                        AND a.user_id = ?
                    WHERE o.user_id = ?
                    GROUP BY o.id
                    ORDER BY o.nom
                `, [req.userId, date, section_id, req.userId, req.userId], (err, operations) => {
                    if (err) {
                        res.status(500).json({ error: err.message });
                        return;
                    }
                    
                    db.all(`
                        SELECT e.nom_famille, e.prenom, a.motif
                        FROM employes e
                        LEFT JOIN affectations a ON e.id = a.employe_id 
                            AND a.date = ? 
                            AND a.section_id = ?
                            AND a.user_id = ?
                        WHERE e.user_id = ? AND (a.present = 0 OR a.present IS NULL)
                        ORDER BY e.nom_famille, e.prenom
                    `, [date, section_id, req.userId, req.userId], (err, absences) => {
                        res.json({
                            total,
                            presents,
                            absents,
                            taux: parseFloat(taux),
                            operations: operations || [],
                            absences: absences || []
                        });
                    });
                });
            }
        );
    });
});

// ==================== HISTORIQUE ====================
app.get('/api/historique', verifyToken, (req, res) => {
    const { date_debut, date_fin, section_id } = req.query;
    
    let query = `
        SELECT h.id, h.date, s.nom as section, h.contenu, h.format,
               'historique' as source, h.created_at
        FROM historique_spa h
        LEFT JOIN sections s ON h.section_id = s.id
        WHERE h.user_id = ?
    `;
    let params = [req.userId];
    
    if (date_debut && date_fin) {
        query += ' AND h.date BETWEEN ? AND ?';
        params.push(date_debut, date_fin);
    }
    
    if (section_id) {
        query += ' AND h.section_id = ?';
        params.push(section_id);
    }
    
    query += ' ORDER BY h.date DESC, h.created_at DESC';
    
    db.all(query, params, (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        
        rows.forEach(row => {
            const lines = row.contenu?.split('\n') || [];
            row.total = 0;
            row.presents = 0;
            row.absents = 0;
            
            lines.forEach(line => {
                if (line.includes('Effectif total:')) {
                    row.total = parseInt(line.split(':')[1]) || 0;
                } else if (line.includes('Présents:')) {
                    row.presents = parseInt(line.split(':')[1]) || 0;
                } else if (line.includes('Absents:')) {
                    row.absents = parseInt(line.split(':')[1]) || 0;
                }
            });
        });
        
        res.json(rows);
    });
});

app.post('/api/historique', verifyToken, (req, res) => {
    const { date, section_id, contenu, format } = req.body;
    
    db.get(
        'SELECT id FROM historique_spa WHERE date = ? AND section_id = ? AND user_id = ?',
        [date, section_id, req.userId],
        (err, row) => {
            if (row) {
                db.run(
                    'UPDATE historique_spa SET contenu = ?, format = ?, created_at = CURRENT_TIMESTAMP WHERE id = ?',
                    [contenu, format || 'txt', row.id],
                    function(err) {
                        if (err) {
                            res.status(500).json({ error: err.message });
                            return;
                        }
                        res.json({ id: row.id, date, section_id, contenu, format });
                    }
                );
            } else {
                db.run(
                    'INSERT INTO historique_spa (date, section_id, contenu, format, user_id) VALUES (?, ?, ?, ?, ?)',
                    [date, section_id, contenu, format || 'txt', req.userId],
                    function(err) {
                        if (err) {
                            res.status(500).json({ error: err.message });
                            return;
                        }
                        res.json({ id: this.lastID, date, section_id, contenu, format });
                    }
                );
            }
        }
    );
});

app.delete('/api/historique/:id', verifyToken, (req, res) => {
    const { id } = req.params;
    db.run('DELETE FROM historique_spa WHERE id = ? AND user_id = ?', [id, req.userId], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ message: 'SPA supprimé' });
    });
});

// ==================== EXPORT ====================
app.get('/api/export', verifyToken, (req, res) => {
    const { format, date, section_id } = req.query;
    
    db.get('SELECT nom FROM sections WHERE id = ? AND user_id = ?', [section_id, req.userId], (err, section) => {
        if (err || !section) {
            res.status(404).json({ error: 'Section non trouvée' });
            return;
        }
        
        db.all(`
            SELECT o.nom as operation, e.nom_famille, e.prenom,
                   a.present, a.mission, a.motif, a.localite, e.telephone
            FROM employes e
            LEFT JOIN operations o ON e.operation_id = o.id
            LEFT JOIN affectations a ON e.id = a.employe_id 
                AND a.date = ? 
                AND a.section_id = ?
                AND a.user_id = ?
            WHERE e.user_id = ?
            ORDER BY o.nom, e.nom_famille, e.prenom
        `, [date, section_id, req.userId, req.userId], (err, data) => {
            
            let content = `SPA du ${date} - ${section.nom}\n\n`;
            
            data.forEach(row => {
                const status = row.present ? '✅' : '❌';
                content += `${row.nom_famille} ${row.prenom} [${row.operation || 'Sans opération'}] ${status}\n`;
                if (row.mission) content += `   Mission: ${row.mission}\n`;
                if (row.motif && !row.present) content += `   Motif: ${row.motif}\n`;
                if (row.localite) content += `   Localité: ${row.localite}\n`;
            });
            
            res.setHeader('Content-Type', 'text/plain');
            res.setHeader('Content-Disposition', `attachment; filename=SPA_${date}.txt`);
            res.send(content);
        });
    });
});

// Route test
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', message: 'Serveur opérationnel' });
});

// Démarrage du serveur
app.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ Serveur démarré sur http://localhost:${PORT}`);
    console.log(`📱 Routes d'authentification:`);
    console.log(`   POST /api/register - Inscription (section_nom + password)`);
    console.log(`   POST /api/login - Connexion (section_nom + password)`);
});