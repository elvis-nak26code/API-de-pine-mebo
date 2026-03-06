const express = require('express');
const cors = require('cors');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Database
const db = new sqlite3.Database(process.env.DB_PATH);

// Création des tables
db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS sections (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nom TEXT UNIQUE NOT NULL
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS operations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nom TEXT UNIQUE NOT NULL,
        description TEXT
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS employes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nom_famille TEXT NOT NULL,
        prenom TEXT NOT NULL,
        telephone TEXT,
        operation_id INTEGER,
        FOREIGN KEY (operation_id) REFERENCES operations(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS affectations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        employe_id INTEGER NOT NULL,
        date TEXT NOT NULL,
        present INTEGER DEFAULT 0,
        mission TEXT,
        motif TEXT,
        section_id INTEGER NOT NULL,
        FOREIGN KEY (employe_id) REFERENCES employes(id),
        FOREIGN KEY (section_id) REFERENCES sections(id),
        UNIQUE(employe_id, date, section_id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS historique_spa (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL,
        section_id INTEGER NOT NULL,
        contenu TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (section_id) REFERENCES sections(id)
    )`);
});

// Routes API
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', message: 'Serveur opérationnel' });
});

// ==================== SECTIONS ====================
app.get('/api/sections', (req, res) => {
    db.all('SELECT * FROM sections ORDER BY nom', [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

app.post('/api/sections', (req, res) => {
    const { nom } = req.body;
    if (!nom) {
        res.status(400).json({ error: 'Le nom est requis' });
        return;
    }
    db.run('INSERT INTO sections (nom) VALUES (?)', [nom], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ id: this.lastID, nom });
    });
});

app.put('/api/sections/:id', (req, res) => {
    const { nom } = req.body;
    const { id } = req.params;
    db.run('UPDATE sections SET nom = ? WHERE id = ?', [nom, id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ id, nom });
    });
});

app.delete('/api/sections/:id', (req, res) => {
    const { id } = req.params;
    db.run('DELETE FROM sections WHERE id = ?', [id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ message: 'Section supprimée' });
    });
});

// ==================== OPERATIONS ====================
app.get('/api/operations', (req, res) => {
    db.all('SELECT * FROM operations ORDER BY nom', [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

app.post('/api/operations', (req, res) => {
    const { nom, description } = req.body;
    if (!nom) {
        res.status(400).json({ error: 'Le nom est requis' });
        return;
    }
    db.run('INSERT INTO operations (nom, description) VALUES (?, ?)', [nom, description || ''], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ id: this.lastID, nom, description });
    });
});

app.put('/api/operations/:id', (req, res) => {
    const { nom, description } = req.body;
    const { id } = req.params;
    db.run('UPDATE operations SET nom = ?, description = ? WHERE id = ?', [nom, description || '', id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ id, nom, description });
    });
});

app.delete('/api/operations/:id', (req, res) => {
    const { id } = req.params;
    db.run('DELETE FROM operations WHERE id = ?', [id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ message: 'Opération supprimée' });
    });
});

// ==================== EMPLOYES ====================
app.get('/api/employes', (req, res) => {
    const { operation_id } = req.query;
    let query = `SELECT e.*, o.nom as operation_nom 
                 FROM employes e 
                 LEFT JOIN operations o ON e.operation_id = o.id`;
    let params = [];
    
    if (operation_id) {
        query += ' WHERE e.operation_id = ?';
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

app.post('/api/employes', (req, res) => {
    const { nom_famille, prenom, telephone, operation_id } = req.body;
    if (!nom_famille || !prenom) {
        res.status(400).json({ error: 'Nom et prénom requis' });
        return;
    }
    db.run(
        'INSERT INTO employes (nom_famille, prenom, telephone, operation_id) VALUES (?, ?, ?, ?)',
        [nom_famille.toUpperCase(), prenom, telephone || '', operation_id || null],
        function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ id: this.lastID, nom_famille, prenom, telephone, operation_id });
        }
    );
});

app.put('/api/employes/:id', (req, res) => {
    const { nom_famille, prenom, telephone, operation_id } = req.body;
    const { id } = req.params;
    db.run(
        'UPDATE employes SET nom_famille = ?, prenom = ?, telephone = ?, operation_id = ? WHERE id = ?',
        [nom_famille.toUpperCase(), prenom, telephone || '', operation_id || null, id],
        function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ id, nom_famille, prenom, telephone, operation_id });
        }
    );
});

app.delete('/api/employes/:id', (req, res) => {
    const { id } = req.params;
    db.run('DELETE FROM affectations WHERE employe_id = ?', [id], (err) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        db.run('DELETE FROM employes WHERE id = ?', [id], function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ message: 'Employé supprimé' });
        });
    });
});

// ==================== PRESENCES ====================
app.get('/api/presences', (req, res) => {
    const { date, section_id, operation_id } = req.query;
    
    if (!date || !section_id) {
        res.status(400).json({ error: 'Date et section requis' });
        return;
    }
    
    let query = `
        SELECT e.id, e.nom_famille, e.prenom, o.nom as operation, 
               e.telephone, a.present, a.mission, a.motif,
               a.id as affectation_id
        FROM employes e
        LEFT JOIN operations o ON e.operation_id = o.id
        LEFT JOIN affectations a ON e.id = a.employe_id 
            AND a.date = ? 
            AND a.section_id = ?
    `;
    let params = [date, section_id];
    
    if (operation_id) {
        query += ' WHERE e.operation_id = ?';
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

app.post('/api/presences', (req, res) => {
    const { employe_id, date, section_id, present, mission, motif } = req.body;
    
    db.get(
        'SELECT id FROM affectations WHERE employe_id = ? AND date = ? AND section_id = ?',
        [employe_id, date, section_id],
        (err, row) => {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            
            if (row) {
                db.run(
                    'UPDATE affectations SET present = ?, mission = ?, motif = ? WHERE id = ?',
                    [present ? 1 : 0, mission || '', motif || '', row.id],
                    function(err) {
                        if (err) {
                            res.status(500).json({ error: err.message });
                            return;
                        }
                        res.json({ id: row.id, employe_id, date, present, mission, motif });
                    }
                );
            } else {
                db.run(
                    'INSERT INTO affectations (employe_id, date, present, mission, motif, section_id) VALUES (?, ?, ?, ?, ?, ?)',
                    [employe_id, date, present ? 1 : 0, mission || '', motif || '', section_id],
                    function(err) {
                        if (err) {
                            res.status(500).json({ error: err.message });
                            return;
                        }
                        res.json({ id: this.lastID, employe_id, date, present, mission, motif });
                    }
                );
            }
        }
    );
});

app.post('/api/presences/mark-all', (req, res) => {
    const { date, section_id, present } = req.body;
    
    db.all('SELECT id FROM employes', [], (err, employes) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        
        let completed = 0;
        employes.forEach(emp => {
            db.get(
                'SELECT id FROM affectations WHERE employe_id = ? AND date = ? AND section_id = ?',
                [emp.id, date, section_id],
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
                            'INSERT INTO affectations (employe_id, date, present, section_id) VALUES (?, ?, ?, ?)',
                            [emp.id, date, present ? 1 : 0, section_id],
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
app.get('/api/stats', (req, res) => {
    const { date, section_id } = req.query;
    
    db.get('SELECT COUNT(*) as total FROM employes', [], (err, totalRow) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        
        db.get(
            'SELECT COUNT(*) as presents FROM affectations WHERE date = ? AND section_id = ? AND present = 1',
            [date, section_id],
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
                    LEFT JOIN employes e ON o.id = e.operation_id
                    LEFT JOIN affectations a ON e.id = a.employe_id 
                        AND a.date = ? 
                        AND a.section_id = ?
                    GROUP BY o.id
                    ORDER BY o.nom
                `, [date, section_id], (err, operations) => {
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
                        WHERE a.present = 0 OR a.present IS NULL
                        ORDER BY e.nom_famille, e.prenom
                    `, [date, section_id], (err, absences) => {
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
app.get('/api/historique', (req, res) => {
    const { date_debut, date_fin, section_id } = req.query;
    
    let query = `
        SELECT h.id, h.date, s.nom as section, h.contenu, 
               'historique' as source, h.created_at
        FROM historique_spa h
        LEFT JOIN sections s ON h.section_id = s.id
        WHERE 1=1
    `;
    let params = [];
    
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
        
        // Ajouter les stats pour chaque entrée
        rows.forEach(row => {
            const lines = row.contenu.split('\n');
            row.total = 0;
            row.presents = 0;
            row.absents = 0;
            
            lines.forEach(line => {
                if (line.includes('EFFECTIF THÉORIQUE:')) {
                    row.total = parseInt(line.split(':')[1]) || 0;
                } else if (line.includes('PRÉSENTS:')) {
                    row.presents = parseInt(line.split(':')[1]) || 0;
                } else if (line.includes('ABSENTS:')) {
                    row.absents = parseInt(line.split(':')[1]) || 0;
                }
            });
        });
        
        res.json(rows);
    });
});

app.post('/api/historique', (req, res) => {
    const { date, section_id, contenu } = req.body;
    
    db.get(
        'SELECT id FROM historique_spa WHERE date = ? AND section_id = ?',
        [date, section_id],
        (err, row) => {
            if (row) {
                db.run(
                    'UPDATE historique_spa SET contenu = ?, created_at = CURRENT_TIMESTAMP WHERE id = ?',
                    [contenu, row.id],
                    function(err) {
                        if (err) {
                            res.status(500).json({ error: err.message });
                            return;
                        }
                        res.json({ id: row.id, date, section_id, contenu });
                    }
                );
            } else {
                db.run(
                    'INSERT INTO historique_spa (date, section_id, contenu) VALUES (?, ?, ?)',
                    [date, section_id, contenu],
                    function(err) {
                        if (err) {
                            res.status(500).json({ error: err.message });
                            return;
                        }
                        res.json({ id: this.lastID, date, section_id, contenu });
                    }
                );
            }
        }
    );
});

app.delete('/api/historique/:id', (req, res) => {
    const { id } = req.params;
    db.run('DELETE FROM historique_spa WHERE id = ?', [id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ message: 'SPA supprimé' });
    });
});

// ==================== EXPORT ====================
app.get('/api/export', (req, res) => {
    const { format, date, section_id } = req.query;
    
    db.get('SELECT nom FROM sections WHERE id = ?', [section_id], (err, section) => {
        if (err || !section) {
            res.status(404).json({ error: 'Section non trouvée' });
            return;
        }
        
        db.all(`
            SELECT o.nom as operation, e.nom_famille, e.prenom,
                   a.present, a.mission, a.motif, e.telephone
            FROM operations o
            LEFT JOIN employes e ON o.id = e.operation_id
            LEFT JOIN affectations a ON e.id = a.employe_id 
                AND a.date = ? 
                AND a.section_id = ?
            WHERE o.id IN (SELECT DISTINCT operation_id FROM employes WHERE operation_id IS NOT NULL)
            ORDER BY o.nom, e.nom_famille, e.prenom
        `, [date, section_id], (err, data) => {
            
            let content = `SPA du ${date} - ${section.nom}\n\n`;
            
            data.forEach(row => {
                const status = row.present ? '✅' : '❌';
                content += `${row.nom_famille} ${row.prenom} [${row.operation || 'Sans opération'}] ${status}\n`;
                if (row.mission) content += `   Mission: ${row.mission}\n`;
                if (row.motif && !row.present) content += `   Motif: ${row.motif}\n`;
            });
            
            res.setHeader('Content-Type', 'text/plain');
            res.setHeader('Content-Disposition', `attachment; filename=SPA_${date}.txt`);
            res.send(content);
        });
    });
});

// Démarrage du serveur
app.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ Serveur démarré sur http://localhost:${PORT}`);
    console.log(`📱 Pour tester: http://localhost:${PORT}/api/health`);
});