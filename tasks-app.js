/**
 * Volunteer tasks page functionality for FoodShare app
 * Handles task management and delivery workflow
 */

import { requireAuth, ensureProfileRole } from './app.js';
import { 
    getAvailableTasks, 
    getMyTasks, 
    takeTask, 
    markPickedUp, 
    markDelivered, 
    cancelDelivery,
    generateDirectionsLink,
    getDeliveryStatusText,
    getDeliveryStatusColor,
    getAvailableActions,
    subscribeToDeliveries
} from './deliveries.js';

// Global variables
let unsubscribeDeliveries = null;

/**
 * Initialize the tasks page
 */
async function initTasksPage() {
    try {
        // Require authentication
        if (!await requireAuth()) return;
        
        // Ensure user has volunteer role
        if (!await ensureProfileRole()) return;
        
        // Check if user is volunteer
        const userProfile = await getProfile();
        if (userProfile.role !== 'volunteer') {
            window.location.href = 'dashboard.html';
            return;
        }
        
        // Set up event handlers
        setupEventHandlers();
        
        // Load initial data
        await loadAvailableTasks();
        await loadMyTasks();
        
        // Set up realtime subscriptions
        setupRealtimeSubscriptions();
        
    } catch (error) {
        console.error('Failed to initialize tasks page:', error);
        showToast('Failed to initialize page', 'error');
    }
}

/**
 * Set up event handlers for tabs and interactions
 */
function setupEventHandlers() {
    // Tab switching
    document.getElementById('available-tab').onclick = () => switchTab('available');
    document.getElementById('my-tasks-tab').onclick = () => switchTab('my-tasks');
}

/**
 * Switch between tabs
 */
function switchTab(tabName) {
    const availableTab = document.getElementById('available-tab');
    const myTasksTab = document.getElementById('my-tasks-tab');
    const availableSection = document.getElementById('available-tasks-section');
    const myTasksSection = document.getElementById('my-tasks-section');
    
    if (tabName === 'available') {
        availableTab.className = 'border-b-2 border-blue-500 text-blue-600 py-2 px-1 text-sm font-medium';
        myTasksTab.className = 'border-b-2 border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 py-2 px-1 text-sm font-medium';
        
        availableSection.classList.remove('hidden');
        myTasksSection.classList.add('hidden');
    } else {
        myTasksTab.className = 'border-b-2 border-blue-500 text-blue-600 py-2 px-1 text-sm font-medium';
        availableTab.className = 'border-b-2 border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 py-2 px-1 text-sm font-medium';
        
        myTasksSection.classList.remove('hidden');
        availableSection.classList.add('hidden');
    }
}

/**
 * Load available delivery tasks
 */
async function loadAvailableTasks() {
    try {
        showAvailableLoading(true);
        
        const tasks = await getAvailableTasks();
        
        updateAvailableTasksList(tasks);
        
    } catch (error) {
        console.error('Error loading available tasks:', error);
        showToast('Failed to load available tasks', 'error');
    } finally {
        showAvailableLoading(false);
    }
}

/**
 * Load volunteer's assigned tasks
 */
async function loadMyTasks() {
    try {
        showMyTasksLoading(true);
        
        const tasks = await getMyTasks();
        
        updateMyTasksList(tasks);
        
    } catch (error) {
        console.error('Error loading my tasks:', error);
        showToast('Failed to load your tasks', 'error');
    } finally {
        showMyTasksLoading(false);
    }
}

/**
 * Update available tasks list
 */
function updateAvailableTasksList(tasks) {
    const tasksList = document.getElementById('available-tasks-list');
    const emptyState = document.getElementById('available-empty');
    
    if (tasks.length === 0) {
        emptyState.classList.remove('hidden');
        return;
    }
    
    emptyState.classList.add('hidden');
    
    const tasksHtml = tasks.map(task => createAvailableTaskCard(task)).join('');
    tasksList.innerHTML = tasksHtml;
    
    // Add event handlers
    tasks.forEach((task, index) => {
        const takeButton = tasksList.children[index]?.querySelector('[data-task-id]');
        if (takeButton) {
            takeButton.onclick = () => handleTakeTask(task.id);
        }
    });
}

/**
 * Update my tasks list
 */
function updateMyTasksList(tasks) {
    const tasksList = document.getElementById('my-tasks-list');
    const emptyState = document.getElementById('my-tasks-empty');
    
    if (tasks.length === 0) {
        emptyState.classList.remove('hidden');
        return;
    }
    
    emptyState.classList.add('hidden');
    
    const tasksHtml = tasks.map(task => createMyTaskCard(task)).join('');
    tasksList.innerHTML = tasksHtml;
    
    // Add event handlers
    tasks.forEach((task, index) => {
        const card = tasksList.children[index];
        if (card) {
            const pickUpButton = card.querySelector('[data-pickup]');
            const deliverButton = card.querySelector('[data-deliver]');
            const cancelButton = card.querySelector('[data-cancel]');
            const navigateButton = card.querySelector('[data-navigate]');
            
            if (pickUpButton) pickUpButton.onclick = () => handlePickUp(task.id);
            if (deliverButton) deliverButton.onclick = () => handleDeliver(task.id);
            if (cancelButton) cancelButton.onclick = () => handleCancel(task.id);
            if (navigateButton) navigateButton.onclick = () => handleNavigate(task.claims.food_listings);
        }
    });
}

/**
 * Create available task card
 */
function createAvailableTaskCard(task) {
    const listing = task.food_listings;
    const receiver = task.profiles;
    
    return `
        <div class="border rounded-lg p-4 hover:shadow-md transition-shadow bg-white">
            <div class="flex justify-between items-start">
                <div class="flex-1">
                    <h3 class="text-lg font-medium text-gray-900">${listing.title}</h3>
                    <p class="text-sm text-gray-600 mt-1">${listing.description || 'No description'}</p>
                    
                    <div class="mt-3 space-y-1">
                        <div class="text-xs text-gray-500">
                            🍽️ ${listing.servings} servings • ${listing.vegetarian ? '🥬 Vegetarian' : '🍖 Non-vegetarian'}
                        </div>
                        <div class="text-xs text-gray-500">
                            📍 Pickup: ${listing.address_text}
                        </div>
                        <div class="text-xs text-gray-500">
                            👤 Receiver: ${receiver.full_name || 'Anonymous'}
                        </div>
                        <div class="text-xs text-gray-500">
                            ⏰ Ready: ${new Date(listing.ready_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                    </div>
                </div>
                
                ${listing.photo_url ? 
                    `<img src="${listing.photo_url}" alt="${listing.title}" class="w-20 h-20 object-cover rounded-lg ml-4">` : 
                    '<div class="w-20 h-20 bg-gray-200 rounded-lg ml-4 flex items-center justify-center text-gray-400 text-xs">No Photo</div>'
                }
            </div>
            
            <div class="mt-4 flex space-x-2">
                <button data-task-id="${task.id}" 
                        class="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors">
                    Take Task
                </button>
                <a href="${generateDirectionsLink(listing.lat, listing.lng, listing.address_text)}" 
                   target="_blank"
                   class="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors">
                    🗺️ Navigate
                </a>
            </div>
        </div>
    `;
}

/**
 * Create my task card
 */
function createMyTaskCard(task) {
    const listing = task.claims.food_listings;
    const receiver = task.claims.profiles;
    const actions = getAvailableActions(task.status);
    
    return `
        <div class="border rounded-lg p-4 hover:shadow-md transition-shadow bg-white">
            <div class="flex justify-between items-start">
                <div class="flex-1">
                    <h3 class="text-lg font-medium text-gray-900">${listing.title}</h3>
                    <p class="text-sm text-gray-600 mt-1">${listing.description || 'No description'}</p>
                    
                    <div class="mt-3 space-y-1">
                        <div class="text-xs text-gray-500">
                            🍽️ ${listing.servings} servings • ${listing.vegetarian ? '🥬 Vegetarian' : '🍖 Non-vegetarian'}
                        </div>
                        <div class="text-xs text-gray-500">
                            📍 Pickup: ${listing.address_text}
                        </div>
                        <div class="text-xs text-gray-500">
                            👤 Receiver: ${receiver.full_name || 'Anonymous'}
                        </div>
                        <div class="text-xs font-medium ${getDeliveryStatusColor(task.status)}">
                            ${getDeliveryStatusText(task.status)}
                        </div>
                    </div>
                </div>
                
                ${listing.photo_url ? 
                    `<img src="${listing.photo_url}" alt="${listing.title}" class="w-20 h-20 object-cover rounded-lg ml-4">` : 
                    '<div class="w-20 h-20 bg-gray-200 rounded-lg ml-4 flex items-center justify-center text-gray-400 text-xs">No Photo</div>'
                }
            </div>
            
            <div class="mt-4 flex flex-wrap gap-2">
                ${actions.canPickUp ? 
                    `<button data-pickup class="px-4 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700 transition-colors">
                        📦 Mark Picked Up
                    </button>` : ''
                }
                
                ${actions.canDeliver ? 
                    `<button data-deliver class="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors">
                        ✅ Mark Delivered
                    </button>` : ''
                }
                
                ${actions.canCancel ? 
                    `<button data-cancel class="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors">
                        ❌ Cancel
                    </button>` : ''
                }
                
                <a href="${generateDirectionsLink(listing.lat, listing.lng, listing.address_text)}" 
                   target="_blank"
                   class="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors">
                    🗺️ Navigate
                </a>
            </div>
        </div>
    `;
}

/**
 * Handle take task
 */
async function handleTakeTask(claimId) {
    try {
        const result = await takeTask(claimId);
        
        if (result.success) {
            showToast('Task taken successfully!', 'success');
            
            // Reload both lists
            await loadAvailableTasks();
            await loadMyTasks();
        } else {
            throw new Error(result.error);
        }
        
    } catch (error) {
        console.error('Error taking task:', error);
        showToast(error.message || 'Failed to take task', 'error');
    }
}

/**
 * Handle mark picked up
 */
async function handlePickUp(deliveryId) {
    try {
        const result = await markPickedUp(deliveryId);
        
        if (result.success) {
            showToast('Marked as picked up!', 'success');
            await loadMyTasks();
        } else {
            throw new Error(result.error);
        }
        
    } catch (error) {
        console.error('Error marking picked up:', error);
        showToast(error.message || 'Failed to update status', 'error');
    }
}

/**
 * Handle mark delivered
 */
async function handleDeliver(deliveryId) {
    try {
        const result = await markDelivered(deliveryId);
        
        if (result.success) {
            showToast('Delivery completed! Thank you for helping!', 'success');
            await loadMyTasks();
        } else {
            throw new Error(result.error);
        }
        
    } catch (error) {
        console.error('Error marking delivered:', error);
        showToast(error.message || 'Failed to update status', 'error');
    }
}

/**
 * Handle cancel delivery
 */
async function handleCancel(deliveryId) {
    if (!confirm('Are you sure you want to cancel this delivery task?')) {
        return;
    }
    
    try {
        const result = await cancelDelivery(deliveryId);
        
        if (result.success) {
            showToast('Delivery cancelled', 'info');
            await loadMyTasks();
        } else {
            throw new Error(result.error);
        }
        
    } catch (error) {
        console.error('Error cancelling delivery:', error);
        showToast(error.message || 'Failed to cancel delivery', 'error');
    }
}

/**
 * Handle navigate to location
 */
function handleNavigate(listing) {
    const directionsUrl = generateDirectionsLink(listing.lat, listing.lng, listing.address_text);
    window.open(directionsUrl, '_blank');
}

/**
 * Show available tasks loading state
 */
function showAvailableLoading(loading) {
    const loadingState = document.getElementById('available-loading');
    if (loading) {
        loadingState.classList.remove('hidden');
    } else {
        loadingState.classList.add('hidden');
    }
}

/**
 * Show my tasks loading state
 */
function showMyTasksLoading(loading) {
    const loadingState = document.getElementById('my-tasks-loading');
    if (loading) {
        loadingState.classList.remove('hidden');
    } else {
        loadingState.classList.add('hidden');
    }
}

/**
 * Set up realtime subscriptions
 */
function setupRealtimeSubscriptions() {
    // Subscribe to delivery changes
    unsubscribeDeliveries = subscribeToDeliveries((payload) => {
        handleDeliveryChange(payload);
    });
}

/**
 * Handle delivery changes from realtime
 */
function handleDeliveryChange(payload) {
    const { eventType, new: newRecord, old: oldRecord } = payload;
    
    if (eventType === 'INSERT' || eventType === 'UPDATE' || eventType === 'DELETE') {
        // Reload both lists to reflect changes
        loadAvailableTasks();
        loadMyTasks();
    }
}

/**
 * Get user profile (helper function)
 */
async function getProfile() {
    try {
        const { getProfile } = await import('./supabase.js');
        return await getProfile();
    } catch (error) {
        console.error('Error getting profile:', error);
        return null;
    }
}

/**
 * Show toast message
 */
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const content = document.getElementById('toast-content');
    
    if (container && content) {
        content.textContent = message;
        content.className = `px-4 py-3 rounded-md shadow-lg ${
            type === 'success' ? 'bg-green-500 text-white' : 
            type === 'error' ? 'bg-red-500 text-white' : 
            type === 'warning' ? 'bg-yellow-500 text-white' : 
            'bg-blue-500 text-white'
        }`;
        
        container.classList.remove('hidden');
        
        // Auto-hide after 5 seconds
        setTimeout(() => {
            container.classList.add('hidden');
        }, 5000);
    }
}

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (unsubscribeDeliveries) unsubscribeDeliveries();
});

// Initialize page when DOM is loaded
document.addEventListener('DOMContentLoaded', initTasksPage); 