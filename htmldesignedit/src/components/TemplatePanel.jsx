import React, { useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { 
  Layout, 
  Image as ImageIcon, 
  User, 
  Briefcase, 
  Smartphone, 
  Instagram, 
  Facebook, 
  Search,
  Plus,
  Trash2,
  Download,
  Copy,
  ChevronRight,
  Sparkles
} from 'lucide-react';
import { showToast } from './toastService';
import { nanoid } from 'nanoid';

const TEMPLATE_CATEGORIES = [
  { id: 'all', label: 'All Templates', icon: Layout },
  { id: 'social', label: 'Social Media', icon: Instagram },
  { id: 'business', label: 'Business', icon: Briefcase },
  { id: 'personal', label: 'Personal', icon: User },
  { id: 'ads', label: 'Ads & Banners', icon: Plus },
];

const TEMPLATES = [
  {
    id: 'post-1',
    name: 'Modern Instagram Post',
    category: 'social',
    width: 1080,
    height: 1080,
    thumbnail: 'https://images.unsplash.com/photo-1611162617474-5b21e879e113?w=300&h=300&fit=crop',
    nodes: [
      { id: nanoid(), type: 'rect', name: 'Background', x: 0, y: 0, w: 1080, h: 1080, fill: '#f8f9fa', locked: true },
      { id: nanoid(), type: 'image', name: 'Product Image', x: 140, y: 140, w: 800, h: 600, src: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800' },
      { id: nanoid(), type: 'text', name: 'Headline', x: 140, y: 780, text: 'NEW ARRIVAL', fontSize: 84, fontWeight: 800, fontFamily: 'Inter', fill: '#1a1a1a' },
      { id: nanoid(), type: 'text', name: 'Subline', x: 140, y: 880, text: 'Limited edition collection available now.', fontSize: 32, fontFamily: 'Inter', fill: '#666' },
      { id: nanoid(), type: 'rect', name: 'CTA Decor', x: 140, y: 950, w: 120, h: 8, fill: '#3b82f6' }
    ]
  },
  {
    id: 'story-1',
    name: 'Minimal Story',
    category: 'social',
    width: 1080,
    height: 1920,
    thumbnail: 'https://images.unsplash.com/photo-1621609764095-b32bbe35cf3a?w=300&h=533&fit=crop',
    nodes: [
      { id: nanoid(), type: 'rect', name: 'BG', x: 0, y: 0, w: 1080, h: 1920, fill: '#000' },
      { id: nanoid(), type: 'image', name: 'Portrait', x: 0, y: 0, w: 1080, h: 1920, src: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=1080', opacity: 0.8 },
      { id: nanoid(), type: 'text', name: 'Quote', x: 100, y: 1400, text: '"Design is intelligence made visible."', fontSize: 64, fontStyle: 'italic', fontFamily: 'Inter', fill: '#fff', align: 'center', width: 880 }
    ]
  },
  {
    id: 'biz-card-1',
    name: 'Professional Card',
    category: 'business',
    width: 1050,
    height: 600,
    thumbnail: 'https://images.unsplash.com/photo-1589118949245-7d38baf380d6?w=300&h=171&fit=crop',
    nodes: [
      { id: nanoid(), type: 'rect', name: 'Card BG', x: 0, y: 0, w: 1050, h: 600, fill: '#212529' },
      { id: nanoid(), type: 'rect', name: 'Accent', x: 0, y: 0, w: 40, h: 600, fill: '#3b82f6' },
      { id: nanoid(), type: 'text', name: 'Name', x: 100, y: 200, text: 'JOHN DOE', fontSize: 48, fontWeight: 700, fill: '#fff' },
      { id: nanoid(), type: 'text', name: 'Role', x: 100, y: 260, text: 'Senior Creative Director', fontSize: 24, fill: '#3b82f6' },
      { id: nanoid(), type: 'text', name: 'Contact', x: 100, y: 400, text: 'john@example.com\n+1 (555) 000-1111', fontSize: 18, fill: '#adb5bd', lineHeight: 1.5 }
    ]
  }
];

export default function TemplatePanel({ isOpen, onClose }) {
  const { setPage, addNodes, clear, pushHistory, theme } = useEditorStore();
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const isDark = theme === 'dark';

  const filteredTemplates = TEMPLATES.filter(t => {
    const matchesCat = activeCategory === 'all' || t.category === activeCategory;
    const matchesSearch = t.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const handleApplyTemplate = (template) => {
    if (confirm(`Applying "${template.name}" will clear your current canvas. Continue?`)) {
      clear();
      setPage({ 
        width: template.width, 
        height: template.height, 
        background: template.nodes.find(n => n.name === 'Background')?.fill || '#ffffff' 
      });
      addNodes(template.nodes);
      pushHistory();
      showToast(`Applied template: ${template.name}`, 'success');
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      className={`template-panel animate-in slide-in-from-left duration-300`}
      style={{
        position: 'fixed',
        left: 0,
        top: '48px', // below top menu
        bottom: '24px', // above status bar
        width: '320px',
        backgroundColor: isDark ? '#1e242b' : '#fff',
        borderRight: `1px solid ${isDark ? '#36414c' : '#d0d9e5'}`,
        zIndex: 5000,
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '8px 0 24px rgba(0,0,0,0.15)'
      }}
    >
      {/* Header */}
      <div style={{ padding: '16px', borderBottom: `1px solid ${isDark ? '#36414c' : '#eee'}` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={18} className="text-blue-500" />
            Templates
          </h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', opacity: 0.5 }}>×</button>
        </div>

        {/* Search */}
        <div style={{ position: 'relative' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', opacity: 0.5 }} />
          <input 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search templates..."
            style={{
              width: '100%',
              padding: '8px 12px 8px 32px',
              borderRadius: '8px',
              border: `1px solid ${isDark ? '#444' : '#ddd'}`,
              backgroundColor: isDark ? '#121212' : '#f9f9f9',
              fontSize: '12px',
              outline: 'none'
            }}
          />
        </div>
      </div>

      {/* Categories */}
      <div style={{ display: 'flex', overflowX: 'auto', padding: '12px', gap: '8px', borderBottom: `1px solid ${isDark ? '#36414c' : '#eee'}` }}>
        {TEMPLATE_CATEGORIES.map(cat => {
          const Icon = cat.icon;
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '4px',
                padding: '8px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: active ? (isDark ? '#3b82f6' : '#2563eb') : 'transparent',
                color: active ? '#fff' : (isDark ? '#a2aebe' : '#666'),
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.2s'
              }}
            >
              <Icon size={16} />
              <span style={{ fontSize: '10px', fontWeight: 600 }}>{cat.label}</span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
        {filteredTemplates.map(t => (
          <div 
            key={t.id}
            onClick={() => handleApplyTemplate(t)}
            className="template-card"
            style={{
              cursor: 'pointer',
              borderRadius: '8px',
              overflow: 'hidden',
              border: `1px solid ${isDark ? '#36414c' : '#eee'}`,
              backgroundColor: isDark ? '#2a313a' : '#fcfcfc',
              transition: 'transform 0.2s, box-shadow 0.2s'
            }}
          >
            <div style={{ width: '100%', aspectRatio: t.width / t.height, backgroundColor: '#eee', overflow: 'hidden' }}>
              <img src={t.thumbnail} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt={t.name} />
            </div>
            <div style={{ padding: '8px' }}>
              <div style={{ fontSize: '11px', fontWeight: 700, marginBottom: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.name}</div>
              <div style={{ fontSize: '9px', opacity: 0.6 }}>{t.width} × {t.height}</div>
            </div>
          </div>
        ))}
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        .template-card:hover {
          transform: translateY(-2px);
          box-shadow: 0 4px 12px rgba(0,0,0,0.2);
          border-color: #3b82f6 !important;
        }
      `}} />
    </div>
  );
}
