// Template presets for quick project creation
export const TEMPLATES = {
  Social: {
    name: 'Social Media',
    templates: [
      {
        id: 'instagram-post',
        name: 'Instagram Post',
        icon: '📸',
        width: 1080,
        height: 1080,
        description: 'Square format for Instagram feed'
      },
      {
        id: 'instagram-story',
        name: 'Instagram Story',
        icon: '📱',
        width: 1080,
        height: 1920,
        description: 'Vertical format for Instagram stories'
      },
      {
        id: 'facebook-cover',
        name: 'Facebook Cover',
        icon: '🎭',
        width: 820,
        height: 312,
        description: 'Facebook page cover photo'
      },
      {
        id: 'twitter-post',
        name: 'Twitter/X Post',
        icon: '🐦',
        width: 1200,
        height: 675,
        description: '16:9 format for Twitter posts'
      },
      {
        id: 'linkedin-post',
        name: 'LinkedIn Post',
        icon: '💼',
        width: 1200,
        height: 627,
        description: 'Professional social media post'
      }
    ]
  },
  Print: {
    name: 'Print & Documents',
    templates: [
      {
        id: 'a4-portrait',
        name: 'A4 Portrait',
        icon: '📄',
        width: 2480,
        height: 3508,
        description: '210×297mm at 300 DPI'
      },
      {
        id: 'a4-landscape',
        name: 'A4 Landscape',
        icon: '📃',
        width: 3508,
        height: 2480,
        description: '297×210mm at 300 DPI'
      },
      {
        id: 'business-card',
        name: 'Business Card',
        icon: '💳',
        width: 1050,
        height: 600,
        description: '3.5×2 inches at 300 DPI'
      },
      {
        id: 'flyer-a5',
        name: 'Flyer (A5)',
        icon: '📋',
        width: 1748,
        height: 2480,
        description: '148×210mm at 300 DPI'
      },
      {
        id: 'poster-a3',
        name: 'Poster (A3)',
        icon: '🎪',
        width: 3508,
        height: 4961,
        description: '297×420mm at 300 DPI'
      }
    ]
  },
  Photo: {
    name: 'Photo Formats',
    templates: [
      {
        id: 'wallet',
        name: 'Wallet Photo',
        icon: '🪪',
        width: 600,
        height: 900,
        description: '2×3 inches at 300 DPI'
      },
      {
        id: 'photo-5x7',
        name: '5×7 Photo',
        icon: '🖼️',
        width: 1500,
        height: 2100,
        description: '5×7 inches at 300 DPI'
      },
      {
        id: 'photo-8x10',
        name: '8×10 Photo',
        icon: '🖼️',
        width: 2400,
        height: 3000,
        description: '8×10 inches at 300 DPI'
      }
    ]
  },
  Screen: {
    name: 'Screen Formats',
    templates: [
      {
        id: 'hd-1080',
        name: 'Full HD (1080p)',
        icon: '🖥️',
        width: 1920,
        height: 1080,
        description: '1920×1080 screen resolution'
      },
      {
        id: '4k-uhd',
        name: '4K UHD',
        icon: '📺',
        width: 3840,
        height: 2160,
        description: '3840×2160 ultra HD'
      },
      {
        id: 'hd-720',
        name: 'HD (720p)',
        icon: '💻',
        width: 1280,
        height: 720,
        description: '1280×720 screen resolution'
      }
    ]
  },
  Mobile: {
    name: 'Mobile & App',
    templates: [
      {
        id: 'mobile-screen',
        name: 'Mobile Screen',
        icon: '📱',
        width: 375,
        height: 812,
        description: 'iPhone X/11/12 screen'
      },
      {
        id: 'tablet-screen',
        name: 'Tablet Screen',
        icon: '📲',
        width: 768,
        height: 1024,
        description: 'iPad screen size'
      },
      {
        id: 'app-icon',
        name: 'App Icon',
        icon: '🎯',
        width: 1024,
        height: 1024,
        description: 'iOS/Android app icon'
      },
      {
        id: 'splash-screen',
        name: 'Splash Screen',
        icon: '✨',
        width: 1080,
        height: 1920,
        description: 'Mobile app splash screen'
      }
    ]
  },
  Ads: {
    name: 'Advertising',
    templates: [
      {
        id: 'google-display',
        name: 'Google Display Ad',
        icon: '🎯',
        width: 336,
        height: 280,
        description: 'Large rectangle ad'
      },
      {
        id: 'leaderboard',
        name: 'Leaderboard',
        icon: '🏆',
        width: 728,
        height: 90,
        description: 'Website leaderboard ad'
      },
      {
        id: 'skyscraper',
        name: 'Skyscraper',
        icon: '🏢',
        width: 160,
        height: 600,
        description: 'Vertical skyscraper ad'
      },
      {
        id: 'square-ad',
        name: 'Square Ad',
        icon: '⬜',
        width: 250,
        height: 250,
        description: 'Square banner ad'
      }
    ]
  }
};

// Helper function to create a new project from template
export function createProjectFromTemplate(templateId) {
  // Find template
  let template = null;
  for (const category of Object.values(TEMPLATES)) {
    template = category.templates.find(t => t.id === templateId);
    if (template) break;
  }
  
  if (!template) return null;
  
  return {
    width: template.width,
    height: template.height,
    background: '#ffffff',
    name: template.name
  };
}
