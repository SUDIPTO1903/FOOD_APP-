/**
 * Admin Dashboard Application
 * Handles admin-specific functionality and metrics
 */

import { getSupabase, getUser, getProfile } from './supabase.js';
import { renderMetrics, exportMetricsCSV, getRecentActivity } from './metrics.js';

// Initialize the admin dashboard
async function initAdminDashboard() {
    try {
        const user = await getUser();
        if (!user) {
            window.location.href = 'index.html';
            return;
        }

        const profile = await getProfile(user.id);
        if (!profile || profile.role !== 'admin') {
            window.location.href = 'dashboard.html';
            return;
        }

        // Set up UI
        setupUI(profile);
        
        // Load metrics
        await loadMetrics();
        
        // Load recent activity
        await loadRecentActivity();
        
        // Set up event listeners
        setupEventListeners();
        
    } catch (error) {
        console.error('Error initializing admin dashboard:', error);
        showError('Failed to load admin dashboard');
    }
}

// Set up the admin UI
function setupUI(profile) {
    // Update welcome message if it exists
    const welcomeMessage = document.getElementById('welcome-message');
    if (welcomeMessage) {
        welcomeMessage.textContent = `Welcome, ${profile.full_name || 'Admin'}`;
    }
    
    // Update role description if it exists
    const roleDescription = document.getElementById('role-description');
    if (roleDescription) {
        roleDescription.textContent = 'Monitor system metrics and manage platform operations';
    }
}

// Load metrics data
async function loadMetrics() {
    try {
        await renderMetrics();
    } catch (error) {
        console.error('Error loading metrics:', error);
        showError('Failed to load metrics data');
    }
}

// Load recent activity
async function loadRecentActivity() {
    try {
        const activityContainer = document.getElementById('recent-activity');
        const loadingElement = document.getElementById('activity-loading');
        const emptyElement = document.getElementById('activity-empty');
        
        if (!activityContainer) return;
        
        // Show loading state
        if (loadingElement) loadingElement.classList.remove('hidden');
        if (emptyElement) emptyElement.classList.add('hidden');
        
        // Get activity data
        const activities = await getRecentActivity();
        
        // Hide loading state
        if (loadingElement) loadingElement.classList.add('hidden');
        
        // Show empty state if no activities
        if (!activities || activities.length === 0) {
            if (emptyElement) emptyElement.classList.remove('hidden');
            return;
        }
        
        // Render activities
        activities.forEach(activity => {
            const activityElement = createActivityElement(activity);
            activityContainer.appendChild(activityElement);
        });
        
    } catch (error) {
        console.error('Error loading recent activity:', error);
        showError('Failed to load recent activity');
    }
}

// Create activity element
function createActivityElement(activity) {
    const element = document.createElement('div');
    element.className = 'flex items-center p-3 bg-gray-50 rounded-md';
    
    // Icon based on activity type
    let icon = '📦';
    if (activity.type === 'claim') icon = '🤝';
    if (activity.type === 'delivery') icon = '🚚';
    
    // Format date
    const date = new Date(activity.timestamp).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
    
    element.innerHTML = `
        <div class="flex-shrink-0 mr-3">
            <div class="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
                <span class="text-green-600">${icon}</span>
            </div>
        </div>
        <div class="flex-grow">
            <p class="text-sm font-medium">${activity.description}</p>
        </div>
        <div class="flex-shrink-0 ml-3">
            <span class="text-xs text-gray-500">${date}</span>
        </div>
    `;
    
    return element;
}

// Set up event listeners
function setupEventListeners() {
    const exportButton = document.getElementById('export-csv-btn');
    if (exportButton) {
        exportButton.addEventListener('click', exportMetricsCSV);
    }
}

// Show error message
function showError(message) {
    const errorElement = document.createElement('div');
    errorElement.className = 'bg-red-100 border-l-4 border-red-500 text-red-700 p-4 mb-4';
    errorElement.textContent = message;
    
    const mainContent = document.querySelector('main');
    if (mainContent) {
        mainContent.prepend(errorElement);
        
        // Auto-remove after 5 seconds
        setTimeout(() => {
            errorElement.remove();
        }, 5000);
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', initAdminDashboard);