import React, { useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { TEMPLATES, createProjectFromTemplate } from '../utils/templates';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

// Convert units to pixels for canvas
const convertToPixels = (value, unit, dpi = 72) => {
  if (unit === 'px') return value;
  if (unit === 'in') return Math.round(value * dpi);
  if (unit === 'mm') return Math.round((value / 25.4) * dpi);
  return value;
};

export default function NewProjectDialog({ onClose }) {
  const [activeTab, setActiveTab] = useState('Social');
  const [name, setName] = useState('New Project');
  const [width, setWidth] = useState(1640);
  const [height, setHeight] = useState(664);
  const [dpi, setDpi] = useState(72);
  const [background, setBackground] = useState('#ffffff');
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  
  const { createNewProject } = useEditorStore();

  const handleTemplateClick = (template) => {
    setSelectedTemplate(template.name);
    const w = convertToPixels(template.width, template.unit, dpi);
    const h = convertToPixels(template.height, template.unit, dpi);
    setWidth(w);
    setHeight(h);
    setName(template.name);
  };

  const handleCreate = () => {
    // Validate dimensions
    if (!width || !height || width < 1 || height < 1 || width > 10000 || height > 10000) {
      alert('Canvas dimensions must be between 1 and 10000 pixels.');
      return;
    }
    
    createNewProject(width, height, background, name);
    onClose();
  };

  const tabs = ['Social', 'Print', 'Photo', 'Screen', 'Mobile', 'Ads'];

  return (
    <Dialog open={true} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-[900px] h-[80vh] max-h-[600px] p-0 flex gap-0 overflow-hidden bg-card border-border">
        <DialogHeader className="sr-only">
          <DialogTitle>Create New Project</DialogTitle>
          <DialogDescription>
            Choose a preset and configure canvas settings such as dimensions, DPI, and background.
          </DialogDescription>
        </DialogHeader>
        {/* Left Panel - Templates */}
        <div className="flex-1 flex flex-col border-r border-border">
          {/* Tabs */}
          <div className="flex border-b border-border bg-muted/50">
            {tabs.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex-1 py-2.5 px-2 text-xs font-medium cursor-pointer transition-colors outline-none
                  ${activeTab === tab ? 'bg-card text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Template Grid */}
          <div className="flex-1 overflow-y-auto p-4">
            <div className="grid grid-cols-3 gap-4">
              {TEMPLATES[activeTab]?.templates?.map((template) => {
                const aspectRatio = template.width / template.height;
                const isWide = aspectRatio > 1.5;
                const isTall = aspectRatio < 0.7;
                const maxSize = 120;
                let boxWidth = maxSize;
                let boxHeight = maxSize;

                if (isWide) {
                  boxHeight = maxSize / aspectRatio;
                } else if (isTall) {
                  boxWidth = maxSize * aspectRatio;
                } else {
                  boxWidth = aspectRatio >= 1 ? maxSize : maxSize * aspectRatio;
                  boxHeight = aspectRatio <= 1 ? maxSize : maxSize / aspectRatio;
                }

                return (
                  <div
                    key={template.id}
                    onClick={() => {
                      const config = createProjectFromTemplate(template.id);
                      if (config) {
                        createNewProject(config.width, config.height, config.background);
                        onClose();
                      }
                    }}
                    className="cursor-pointer flex flex-col items-center gap-2 group"
                  >
                    <div
                      style={{ width: boxWidth, height: boxHeight }}
                      className={`flex items-center justify-center text-3xl bg-muted rounded transition-all
                        ${selectedTemplate === template.name ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : 'border border-border group-hover:border-muted-foreground'}`}
                    >
                      {template.icon}
                    </div>
                    <div className="text-center">
                      <div className="text-[11px] text-foreground font-medium">{template.name}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {template.width} × {template.height} px
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Panel - Settings */}
        <div className="w-[300px] p-5 flex flex-col gap-4 bg-card">
          <h3 className="m-0 text-base font-semibold text-foreground">New Project</h3>

          {/* Name */}
          <div className="grid gap-1.5">
            <Label htmlFor="new-project-name" className="text-[11px] text-muted-foreground">Name</Label>
            <Input
              id="new-project-name"
              name="project_name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          {/* Dimensions */}
          <div className="flex gap-2">
            <div className="grid gap-1.5 flex-1">
              <Label htmlFor="new-project-width" className="text-[11px] text-muted-foreground">Width</Label>
              <Input
                id="new-project-width"
                name="project_width"
                type="number"
                min="1"
                max="10000"
                value={width}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!isNaN(val) && val >= 1 && val <= 10000) {
                    setWidth(val);
                  } else if (e.target.value === '') {
                    setWidth(1);
                  }
                }}
              />
            </div>
            <div className="grid gap-1.5 flex-1">
              <Label htmlFor="new-project-height" className="text-[11px] text-muted-foreground">Height</Label>
              <Input
                id="new-project-height"
                name="project_height"
                type="number"
                min="1"
                max="10000"
                value={height}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!isNaN(val) && val >= 1 && val <= 10000) {
                    setHeight(val);
                  } else if (e.target.value === '') {
                    setHeight(1);
                  }
                }}
              />
            </div>
          </div>

          {/* Units */}
          <div className="grid gap-1.5">
            <Label htmlFor="new-project-units" className="text-[11px] text-muted-foreground">Units</Label>
            <Select defaultValue="px">
              <SelectTrigger id="new-project-units" aria-label="Units">
                <SelectValue placeholder="Pixels" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="px">Pixels</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* DPI */}
          <div className="grid gap-1.5">
            <Label htmlFor="new-project-dpi" className="text-[11px] text-muted-foreground">DPI</Label>
            <Select value={String(dpi)} onValueChange={(v) => setDpi(Number(v))}>
              <SelectTrigger id="new-project-dpi" aria-label="DPI">
                <SelectValue placeholder="DPI" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="72">72</SelectItem>
                <SelectItem value="150">150</SelectItem>
                <SelectItem value="300">300</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Background */}
          <div className="grid gap-1.5">
            <Label htmlFor="new-project-background" className="text-[11px] text-muted-foreground">Background</Label>
            <div className="flex gap-2 items-center">
              <Select value={background} onValueChange={setBackground}>
                <SelectTrigger id="new-project-background" className="flex-1" aria-label="Background">
                  <SelectValue placeholder="Background" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="#ffffff">White</SelectItem>
                  <SelectItem value="#000000">Black</SelectItem>
                  <SelectItem value="transparent">Transparent</SelectItem>
                </SelectContent>
              </Select>
              <div className="h-9 w-9 overflow-hidden rounded-md border border-input cursor-pointer shrink-0">
                <input
                  id="new-project-background-color"
                  name="project_background_color"
                  aria-label="Background color picker"
                  type="color"
                  value={background === 'transparent' ? '#ffffff' : background}
                  onChange={(e) => setBackground(e.target.value)}
                  className="w-12 h-12 -ml-1 -mt-1 cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* Create Button */}
          <Button
            onClick={handleCreate}
            className="mt-auto w-full"
          >
            Create
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
