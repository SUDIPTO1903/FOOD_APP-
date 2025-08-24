/**
 * FoodShare App Core
 * Main application logic and routing
 */

import { 
    initSupabase, 
    getUser, 
    signIn, 
    signUp, 
    signOut, 
    getProfile, 
    upsertProfile,
    onAuthChange,
    getFoodListings,
    createFoodListing
} from './supabase.js';

// App state
let currentUser = null;
let currentProfile = null;

/**
 * Initialize the application
 */
async function initApp() {
    try {
        // Get config from HTML
        const config = window.__APP_CONFIG__;
        if (!config?.SUPABASE_URL || !config?.SUPABASE_ANON_KEY) {
            throw new Error('Missing Supabase configuration');
        }
        
        // Initialize Supabase
        initSupabase({
            url: config.SUPABASE_URL,
            anonKey: config.SUPABASE_ANON_KEY
        });
        
        // Set up auth state listener
        onAuthChange(handleAuthChange);
        
        // Check current auth state
        await checkAuthState();
        
        // Set up page-specific functionality
        setupPageFunctionality();
        
    } catch (error) {
        console.error('Failed to initialize app:', error);
        showError('Failed to initialize application');
    }
}

/**
 * Set up page-specific functionality
 */
function setupPageFunctionality() {
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    
    if (currentPage === 'index.html' || currentPage === '') {
        setupAuthPage();
    } else if (currentPage === 'dashboard.html') {
        initDashboard();
    } else if (currentPage === 'tasks.html') {
        initTasksPage();
    } else if (currentPage === 'admin.html') {
        // Admin page is handled by admin-app.js
    }
}

/**
 * Set up authentication page functionality
 */
function setupAuthPage() {
    // Tab switching
    const signinTab = document.getElementById('signin-tab');
    const signupTab = document.getElementById('signup-tab');
    const signinForm = document.getElementById('signin-form');
    const signupForm = document.getElementById('signup-form');
    
    if (signinTab && signupTab && signinForm && signupForm) {
        signinTab.onclick = () => switchTab('signin');
        signupTab.onclick = () => switchTab('signup');
        
        // Form submissions
        signinForm.onsubmit = handleSignIn;
        signupForm.onsubmit = handleSignUp;
    }
}

/**
 * Switch between sign in and sign up tabs
 */
function switchTab(tab) {
    const signinTab = document.getElementById('signin-tab');
    const signupTab = document.getElementById('signup-tab');
    const signinForm = document.getElementById('signin-form');
    const signupForm = document.getElementById('signup-form');
    
    if (tab === 'signin') {
        signinTab.classList.add('border-green-500', 'text-green-600');
        signinTab.classList.remove('border-transparent', 'text-gray-500');
        signupTab.classList.remove('border-green-500', 'text-green-600');
        signupTab.classList.add('border-transparent', 'text-gray-500');
        
        signinForm.classList.remove('hidden');
        signupForm.classList.add('hidden');
    } else {
        signupTab.classList.add('border-green-500', 'text-green-600');
        signupTab.classList.remove('border-transparent', 'text-gray-500');
        signinTab.classList.remove('border-green-500', 'text-green-600');
        signinTab.classList.add('border-transparent', 'text-gray-500');
        
        signupForm.classList.remove('hidden');
        signinForm.classList.add('hidden');
    }
}

/**
 * Handle sign in form submission
 */
async function handleSignIn(e) {
    e.preventDefault();
    
    const email = document.getElementById('signin-email').value;
    const password = document.getElementById('signin-password').value;
    const errorDiv = document.getElementById('signin-error');
    
    try {
        const result = await signIn(email, password);
        
        if (result.success) {
            // Success - auth state change will handle redirect
            hideError(errorDiv);
        } else {
            showError(result.error, errorDiv);
        }
    } catch (error) {
        showError('An unexpected error occurred', errorDiv);
    }
}

/**
 * Handle sign up form submission
 */
async function handleSignUp(e) {
    e.preventDefault();
    
    const email = document.getElementById('signup-email').value;
    const password = document.getElementById('signup-password').value;
    const fullName = document.getElementById('signup-fullname').value;
    const phone = document.getElementById('signup-phone').value;
    const errorDiv = document.getElementById('signup-error');
    
    try {
        // Store user metadata for profile creation
        const result = await signUp(email, password);
        
        if (result.success) {
            // Store metadata for profile creation
            window.userMetadata = { fullName, phone };
            // Success - auth state change will handle redirect
            hideError(errorDiv);
        } else {
            showError(result.error, errorDiv);
        }
    } catch (error) {
        showError('An unexpected error occurred', errorDiv);
    }
}

/**
 * Check current authentication state
 */
async function checkAuthState() {
    const user = await getUser();
    if (user) {
        await handleUserAuthenticated(user);
    } else {
        handleUserUnauthenticated();
    }
}

/**
 * Handle authentication state changes
 */
async function handleAuthChange(event, session) {
    console.log('Auth state changed:', event, session);
    
    if (event === 'SIGNED_IN' && session?.user) {
        await handleUserAuthenticated(session.user);
    } else if (event === 'SIGNED_OUT') {
        handleUserUnauthenticated();
    }
}

/**
 * Handle authenticated user
 */
async function handleUserAuthenticated(user) {
    currentUser = user;
    
    // Get or create profile
    currentProfile = await getProfile(user.id);
    
    if (!currentProfile) {
        // New user - show role selection
        showRoleSelection();
    } else {
        // Existing user - redirect to dashboard
        redirectToDashboard();
    }
}

/**
 * Handle unauthenticated user
 */
function handleUserUnauthenticated() {
    currentUser = null;
    currentProfile = null;
    
    // Redirect to login if not already there
    if (window.location.pathname !== '/index.html' && window.location.pathname !== '/') {
        window.location.href = 'index.html';
    }
}

/**
 * Show role selection modal for new users
 */
function showRoleSelection() {
    const modal = document.getElementById('role-modal');
    if (modal) {
        modal.classList.remove('hidden');
        
        // Set up role selection handlers
        document.getElementById('role-donor').onclick = () => selectRole('donor');
        document.getElementById('role-receiver').onclick = () => selectRole('receiver');
        document.getElementById('role-volunteer').onclick = () => selectRole('volunteer');
    }}
//  * Handle role selection
//  */
async function selectRole(role) {
    try {
        // Get stored metadata
        const metadata = window.userMetadata || {};
        
        // Create profile with selected role
        const profileData = {
            id: currentUser.id,
            full_name: metadata.fullName || 'User',
            role: role,
            phone: metadata.phone || null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };
        
        console.log('Attempting to create profile with data:', profileData);
        
        const result = await upsertProfile(profileData);
        
        if (result.success) {
            console.log('Profile created successfully:', result.data);
            currentProfile = result.data;
            hideRoleSelection();
            redirectToDashboard();
        } else {
            console.error('Profile creation failed:', result.error);
            throw new Error(result.error || 'Unknown error creating profile');
        }
        
    } catch (error) {
        console.error('Error in selectRole:', {
            error: error,
            message: error.message,
            stack: error.stack
        });
        showError(`Failed to create profile: ${error.message || 'Unknown error'}. Please check the console for more details.`);
    }
}

/**
 * Hide role selection modal
 */
function hideRoleSelection() {
    const modal = document.getElementById('role-modal');
    if (modal) {
        modal.classList.add('hidden');
    }
}

/**
 * Redirect to dashboard
 */
function redirectToDashboard() {
    if (window.location.pathname !== '/dashboard.html') {
        window.location.href = 'dashboard.html';
    }
}

/**
 * Require authentication - redirect to login if not authenticated
 */
export async function requireAuth() {
    const user = await getUser();
    if (!user) {
        window.location.href = 'index.html';
        return false;
    }
    return true;
}

/**
 * Ensure user has a profile role
 */
export async function ensureProfileRole() {
    if (!currentProfile) {
        const profile = await getProfile();
        if (!profile) {
            window.location.href = 'index.html';
            return false;
        }
        currentProfile = profile;
    }
    return true;
}

/**
 * Initialize dashboard
 */
async function initDashboard() {
    try {
        // Require authentication
        if (!await requireAuth()) return;
        
        // Ensure profile exists
        if (!await ensureProfileRole()) return;
        
        // Load user info
        loadUserInfo();
        
        // Load role-specific content
        loadDashboardContent();
        
        // Set up event listeners
        setupDashboardEvents();
        
    } catch (error) {
        console.error('Failed to initialize dashboard:', error);
        showError('Failed to load dashboard');
    }
}

/**
 * Load user information into UI
 */
function loadUserInfo() {
    if (currentUser && currentProfile) {
        // Update profile menu
        const userInitial = document.getElementById('user-initial');
        const userName = document.getElementById('user-name');
        const userRole = document.getElementById('user-role');
        const userEmail = document.getElementById('user-email');
        
        if (userInitial) userInitial.textContent = currentProfile.full_name.charAt(0).toUpperCase();
        if (userName) userName.textContent = currentProfile.full_name;
        if (userRole) userRole.textContent = currentProfile.role.charAt(0).toUpperCase() + currentProfile.role.slice(1);
        if (userEmail) userEmail.textContent = currentUser.email;
        
        // Update welcome message
        const welcomeMessage = document.getElementById('welcome-message');
        const roleDescription = document.getElementById('role-description');
        
        if (welcomeMessage) welcomeMessage.textContent = `Welcome back, ${currentProfile.full_name}!`;
        if (roleDescription) roleDescription.textContent = getRoleDescription(currentProfile.role);
    }
}

/**
 * Get role description
 */
function getRoleDescription(role) {
    const descriptions = {
        donor: 'Share your excess food with those in need',
        receiver: 'Find and claim available food nearby',
        volunteer: 'Help deliver food between donors and receivers',
        admin: 'Manage the platform and view impact metrics'
    };
    return descriptions[role] || 'Welcome to FoodShare!';
}

/**
 * Load role-specific dashboard content
 */
async function loadDashboardContent() {
    const container = document.getElementById('dashboard-content');
    if (!container) return;
    
    const role = currentProfile.role;
    
    switch (role) {
        case 'donor':
            await loadDonorContent(container);
            break;
        case 'receiver':
            await loadReceiverContent(container);
            break;
        case 'volunteer':
            await loadVolunteerContent(container);
            break;
        case 'admin':
            await loadAdminContent(container);
            break;
        default:
            container.innerHTML = '<p class="text-gray-500">Unknown role</p>';
    }
}

/**
 * Load donor-specific content
 */
async function loadDonorContent(container) {
    try {
        // Import the listings functions
        const { fetchMyListings, cancelListing, formatStatus, formatTimeUntilExpiry } = await import('./listings.js');
        
        // Get user's listings
        const listings = await fetchMyListings();
        
        container.innerHTML = `
            <div class="space-y-6">
                <!-- Incoming Requests Section -->
                <div class="bg-white rounded-lg shadow p-6">
                    <h3 class="text-lg font-medium text-gray-900 mb-4">Incoming Requests</h3>
                    <div id="incoming-requests" class="space-y-4">
                        <div class="text-center py-4">
                            <div class="animate-spin rounded-full h-6 w-6 border-b-2 border-green-600 mx-auto"></div>
                            <p class="mt-2 text-gray-500">Loading requests...</p>
                        </div>
                    </div>
                </div>
                
                <!-- My Listings Section -->
                <div class="bg-white rounded-lg shadow p-6">
                    <div class="flex justify-between items-center mb-4">
                        <h3 class="text-lg font-medium text-gray-900">My Listings</h3>
                        <a href="listing.html" 
                           class="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors">
                            + Create New
                        </a>
                    </div>
                    
                    ${listings.length > 0 ? 
                        `<div class="space-y-4">
                            ${listings.map(listing => `
                                <div class="border rounded-lg p-4 hover:shadow-md transition-shadow">
                                    <div class="flex justify-between items-start">
                                        <div class="flex-1">
                                            <h4 class="font-medium text-gray-900">${listing.title}</h4>
                                            <p class="text-sm text-gray-600 mt-1">${listing.description || 'No description'}</p>
                                            <div class="mt-3 space-y-1">
                                                <div class="text-xs text-gray-500">
                                                    🍽️ ${listing.servings} servings • ${listing.vegetarian ? '🥬 Vegetarian' : '🍖 Non-vegetarian'}
                                                </div>
                                                <div class="text-xs text-gray-500">
                                                    📍 ${listing.address_text}
                                                </div>
                                                <div class="text-xs text-gray-500">
                                                    ⏰ Expires in ${formatTimeUntilExpiry(listing.expires_at)}
                                                </div>
                                                <div class="text-xs font-medium ${getStatusColor(listing.status)}">
                                                    ${formatStatus(listing.status)}
                                                </div>
                                            </div>
                                        </div>
                                        ${listing.photo_url ? 
                                            `<img src="${listing.photo_url}" alt="${listing.title}" class="w-20 h-20 object-cover rounded-lg ml-4">` : 
                                            '<div class="w-20 h-20 bg-gray-200 rounded-lg ml-4 flex items-center justify-center text-gray-400 text-xs">No Photo</div>'
                                        }
                                    </div>
                                    
                                    ${listing.status === 'available' ? 
                                        `<div class="mt-3 flex space-x-2">
                                            <button onclick="cancelListing('${listing.id}')" 
                                                    class="px-3 py-1 text-sm text-red-600 hover:text-red-800 border border-red-300 rounded hover:bg-red-50 transition-colors">
                                                Cancel Listing
                                            </button>
                                        </div>` : ''
                                    }
                                </div>
                            `).join('')}
                        </div>` : 
                        `<div class="text-center py-8">
                            <p class="text-gray-500 mb-4">No listings yet. Create your first one!</p>
                            <a href="listing.html" 
                               class="inline-block px-6 py-3 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors">
                                Create Your First Listing
                            </a>
                        </div>`
                    }
                </div>
            </div>
        `;
        
        // Make cancelListing function globally available
        window.cancelListing = async (listingId) => {
            try {
                const result = await cancelListing(listingId);
                if (result.success) {
                    // Reload the content to show updated status
                    loadDonorContent(container);
                    showSuccess('Listing cancelled successfully');
                } else {
                    showError(result.error);
                }
            } catch (error) {
                showError('Failed to cancel listing');
            }
        };
        
    } catch (error) {
        console.error('Error loading donor content:', error);
        container.innerHTML = '<p class="text-red-500">Failed to load content</p>';
    }
}

/**
 * Get status color for styling
 */
function getStatusColor(status) {
    const colorMap = {
        'available': 'text-green-600',
        'claimed': 'text-yellow-600',
        'picked_up': 'text-orange-600',
        'delivered': 'text-blue-600',
        'cancelled': 'text-red-600',
        'expired': 'text-gray-600'
    };
    return colorMap[status] || 'text-gray-600';
}

/**
 * Load receiver-specific content
 */
async function loadReceiverContent(container) {
    try {
        container.innerHTML = `
            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <!-- Find Food Card -->
                <div class="bg-white rounded-lg shadow p-6">
                    <h3 class="text-lg font-medium text-gray-900 mb-4">Find Food Nearby</h3>
                    <p class="text-gray-600 mb-4">Browse available food listings in your area</p>
                    <a href="browse.html" 
                       class="inline-block bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition-colors">
                        Browse Food
                    </a>
                </div>
                
                <!-- My Claims Card -->
                <div class="bg-white rounded-lg shadow p-6">
                    <h3 class="text-lg font-medium text-gray-900 mb-4">My Claims</h3>
                    <p class="text-gray-600 mb-4">Track your food requests and pickups</p>
                    <div id="claims-summary" class="text-sm text-gray-500">
                        Loading claims...
                    </div>
                </div>
            </div>
        `;
        
        // Load claims summary
        loadClaimsSummary();
        
        // Show claims section
        showClaimsSection();
        
        // Load incoming requests for donors
        loadIncomingRequests();
        
    } catch (error) {
        console.error('Error loading receiver content:', error);
        container.innerHTML = '<p class="text-red-500">Failed to load content</p>';
    }
}

/**
 * Load volunteer-specific content
 */
async function loadVolunteerContent(container) {
    container.innerHTML = `
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-medium text-gray-900 mb-4">Pickup Tasks</h3>
            <p class="text-gray-600">No pickup tasks available at the moment.</p>
            <p class="text-sm text-gray-500 mt-2">Check back later for new delivery opportunities!</p>
        </div>
    `;
}

/**
 * Load admin-specific content
 */
async function loadAdminContent(container) {
    container.innerHTML = `
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-medium text-gray-900 mb-4">Impact Dashboard</h3>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div class="text-center p-4 bg-green-50 rounded-lg">
                    <div class="text-2xl font-bold text-green-600">0</div>
                    <div class="text-sm text-gray-600">Active Listings</div>
                </div>
                <div class="text-center p-4 bg-blue-50 rounded-lg">
                    <div class="text-2xl font-bold text-blue-600">0</div>
                    <div class="text-sm text-gray-600">Claims Made</div>
                </div>
                <div class="text-center p-4 bg-purple-50 rounded-lg">
                    <div class="text-2xl font-bold text-purple-600">0</div>
                    <div class="text-sm text-gray-600">Deliveries</div>
                </div>
            </div>
        </div>
    `;
}

/**
 * Set up dashboard event listeners
 */
function setupDashboardEvents() {
    // Profile menu toggle
    const profileButton = document.getElementById('profile-menu-button');
    const profileDropdown = document.getElementById('profile-dropdown');
    
    if (profileButton && profileDropdown) {
        profileButton.onclick = () => {
            profileDropdown.classList.toggle('hidden');
        };
        
        // Close dropdown when clicking outside
        document.addEventListener('click', (e) => {
            if (!profileButton.contains(e.target)) {
                profileDropdown.classList.add('hidden');
            }
        });
    }
    
    // Sign out button
    const signoutButton = document.getElementById('signout-button');
    if (signoutButton) {
        signoutButton.onclick = handleSignOut;
    }
}

/**
 * Handle sign out
 */
async function handleSignOut() {
    try {
        const result = await signOut();
        if (result.success) {
            window.location.href = 'index.html';
        } else {
            showError('Failed to sign out');
        }
    } catch (error) {
        showError('An unexpected error occurred');
    }
}

/**
 * Show create listing modal
 */
function showCreateListingModal() {
    const modal = document.getElementById('create-listing-modal');
    if (modal) {
        modal.classList.remove('hidden');
        
        // Set up form submission
        const form = document.getElementById('create-listing-form');
        const cancelButton = document.getElementById('cancel-listing');
        
        form.onsubmit = handleCreateListing;
        cancelButton.onclick = hideCreateListingModal;
    }
}

/**
 * Hide create listing modal
 */
function hideCreateListingModal() {
    const modal = document.getElementById('create-listing-modal');
    if (modal) {
        modal.classList.add('hidden');
        
        // Reset form
        document.getElementById('create-listing-form').reset();
    }
}

/**
 * Handle create listing form submission
 */
async function handleCreateListing(e) {
    e.preventDefault();
    
    try {
        const title = document.getElementById('listing-title').value;
        const description = document.getElementById('listing-description').value;
        const servings = parseInt(document.getElementById('listing-servings').value);
        const expiresIn = parseInt(document.getElementById('listing-expires').value);
        const vegetarian = document.getElementById('listing-vegetarian').checked;
        
        const listingData = {
            created_by: currentUser.id,
            title,
            description,
            servings,
            vegetarian,
            ready_at: new Date().toISOString(),
            expires_at: new Date(Date.now() + expiresIn * 60 * 60 * 1000).toISOString(),
            address_text: 'Your address here', // TODO: Add address input
            lat: 0, // TODO: Add location input
            lng: 0,
            allergens: [], // TODO: Add allergens input
            status: 'available'
        };
        
        const result = await createFoodListing(listingData);
        
        if (result.success) {
            hideCreateListingModal();
            // Reload dashboard content
            loadDashboardContent();
            showSuccess('Food listing created successfully!');
        } else {
            throw new Error(result.error);
        }
        
    } catch (error) {
        console.error('Error creating listing:', error);
        showError('Failed to create listing. Please try again.');
    }
}

/**
 * Get time until expiry
 */
function getTimeUntilExpiry(expiresAt) {
    const now = new Date();
    const expiry = new Date(expiresAt);
    const diff = expiry - now;
    
    if (diff <= 0) return 'Expired';
    
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    
    if (hours > 0) {
        return `${hours}h ${minutes}m`;
    } else {
        return `${minutes}m`;
    }
}

/**
 * Show error message
 */
function showError(message, element = null) {
    if (element) {
        element.textContent = message;
        element.classList.remove('hidden');
    } else {
        // Show global error (you can implement a toast notification here)
        console.error(message);
        alert(message);
    }
}

/**
 * Hide error message
 */
function hideError(element) {
    if (element) {
        element.classList.add('hidden');
    }
}

/**
 * Show success message
 */
function showSuccess(message) {
    // You can implement a toast notification here
    console.log(message);
    alert(message);
}

/**
 * Show claims section for receivers
 */
function showClaimsSection() {
    const claimsSection = document.getElementById('my-claims-section');
    if (claimsSection) {
        claimsSection.classList.remove('hidden');
    }
}

/**
 * Load and display claims summary
 */
async function loadClaimsSummary() {
    try {
        const { getClaimSummary } = await import('./claims.js');
        const summary = await getClaimSummary();
        
        const claimsSummary = document.getElementById('claims-summary');
        if (claimsSummary) {
            claimsSummary.innerHTML = `
                <div class="grid grid-cols-2 gap-4">
                    <div class="text-center">
                        <div class="text-2xl font-bold text-blue-600">${summary.total}</div>
                        <div class="text-xs text-gray-500">Total Claims</div>
                    </div>
                    <div class="text-center">
                        <div class="text-2xl font-bold text-yellow-600">${summary.requested}</div>
                        <div class="text-xs text-gray-500">Pending</div>
                    </div>
                </div>
                <div class="mt-3 text-center">
                    <a href="browse.html" class="text-blue-600 hover:text-blue-800 text-sm">
                        View all claims →
                    </a>
                </div>
            `;
        }
        
        // Load detailed claims
        loadDetailedClaims();
        
    } catch (error) {
        console.error('Error loading claims summary:', error);
        const claimsSummary = document.getElementById('claims-summary');
        if (claimsSummary) {
            claimsSummary.innerHTML = '<p class="text-red-500">Failed to load claims</p>';
        }
    }
}

/**
 * Load incoming requests for donors
 */
async function loadIncomingRequests() {
    try {
        const { getIncomingClaims, generateWhatsAppLink } = await import('./claims.js');
        const requests = await getIncomingClaims();
        
        const requestsContainer = document.getElementById('incoming-requests');
        if (requestsContainer) {
            if (requests.length === 0) {
                requestsContainer.innerHTML = `
                    <div class="text-center py-8">
                        <p class="text-gray-500 mb-4">No pending requests</p>
                        <p class="text-sm text-gray-400">When someone claims your food, it will appear here</p>
                    </div>
                `;
            } else {
                requestsContainer.innerHTML = requests.map(request => `
                    <div class="border rounded-lg p-4 hover:shadow-md transition-shadow">
                        <div class="flex justify-between items-start">
                            <div class="flex-1">
                                <h4 class="font-medium text-gray-900">${request.food_listings.title}</h4>
                                <p class="text-sm text-gray-600 mt-1">${request.food_listings.description || 'No description'}</p>
                                <div class="mt-3 space-y-1">
                                    <div class="text-xs text-gray-500">
                                        🍽️ ${request.food_listings.servings} servings • ${request.food_listings.vegetarian ? '🥬 Vegetarian' : '🍖 Non-vegetarian'}
                                    </div>
                                    <div class="text-xs text-gray-500">
                                        👤 Requested by: ${request.profiles.full_name || 'Anonymous'}
                                    </div>
                                    <div class="text-xs text-gray-500">
                                        📅 Requested: ${new Date(request.created_at).toLocaleDateString()}
                                    </div>
                                </div>
                            </div>
                            ${request.food_listings.photo_url ? 
                                `<img src="${request.food_listings.photo_url}" alt="${request.food_listings.title}" class="w-20 h-20 object-cover rounded-lg ml-4">` : 
                                '<div class="w-20 h-20 bg-gray-200 rounded-lg ml-4 flex items-center justify-center text-gray-400 text-xs">No Photo</div>'
                            }
                        </div>
                        
                        <div class="mt-3 flex flex-wrap gap-2">
                            <button onclick="approveRequest('${request.id}')" 
                                    class="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors">
                                ✅ Approve
                            </button>
                            <button onclick="rejectRequest('${request.id}')" 
                                    class="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors">
                                ❌ Reject
                            </button>
                            ${generateWhatsAppLink(request) ? 
                                `<a href="${generateWhatsAppLink(request)}" 
                                   target="_blank"
                                   class="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors">
                                    💬 WhatsApp
                                </a>` : ''
                            }
                        </div>
                    </div>
                `).join('');
                
                // Make functions globally available
                window.approveRequest = async (requestId) => {
                    try {
                        const { approveClaim } = await import('./claims.js');
                        const result = await approveClaim(requestId);
                        if (result.success) {
                            // Reload requests and listings
                            loadIncomingRequests();
                            loadDonorContent(container);
                            showSuccess('Request approved successfully');
                        } else {
                            showError(result.error);
                        }
                    } catch (error) {
                        showError('Failed to approve request');
                    }
                };
                
                window.rejectRequest = async (requestId) => {
                    try {
                        const { rejectClaim } = await import('./claims.js');
                        const result = await rejectClaim(requestId);
                        if (result.success) {
                            // Reload requests and listings
                            loadIncomingRequests();
                            loadDonorContent(container);
                            showSuccess('Request rejected');
                        } else {
                            showError(result.error);
                        }
                    } catch (error) {
                        showError('Failed to reject request');
                    }
                };
            }
        }
        
    } catch (error) {
        console.error('Error loading incoming requests:', error);
        const requestsContainer = document.getElementById('incoming-requests');
        if (requestsContainer) {
            requestsContainer.innerHTML = '<p class="text-red-500">Failed to load requests</p>';
        }
    }
}

/**
 * Load and display detailed claims
 */
async function loadDetailedClaims() {
    try {
        const { getMyClaims, getClaimStatusText, getClaimStatusColor, canCancelClaim } = await import('./claims.js');
        const claims = await getMyClaims();
        
        const claimsContent = document.getElementById('claims-content');
        if (claimsContent) {
            if (claims.length === 0) {
                claimsContent.innerHTML = `
                    <div class="text-center py-8">
                        <p class="text-gray-500 mb-4">No claims yet</p>
                        <a href="browse.html" 
                           class="inline-block px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors">
                            Browse Available Food
                        </a>
                    </div>
                `;
            } else {
                claimsContent.innerHTML = claims.map(claim => `
                    <div class="border rounded-lg p-4 hover:shadow-md transition-shadow">
                        <div class="flex justify-between items-start">
                            <div class="flex-1">
                                <h4 class="font-medium text-gray-900">${claim.food_listings.title}</h4>
                                <p class="text-sm text-gray-600 mt-1">${claim.food_listings.description || 'No description'}</p>
                                <div class="mt-3 space-y-1">
                                    <div class="text-xs text-gray-500">
                                        🍽️ ${claim.food_listings.servings} servings • ${claim.food_listings.vegetarian ? '🥬 Vegetarian' : '🍖 Non-vegetarian'}
                                    </div>
                                    <div class="text-xs text-gray-500">
                                        📍 ${claim.food_listings.address_text}
                                    </div>
                                    <div class="text-xs font-medium ${getClaimStatusColor(claim.status)}">
                                        ${getClaimStatusText(claim.status)}
                                    </div>
                                </div>
                            </div>
                            ${claim.food_listings.photo_url ? 
                                `<img src="${claim.food_listings.photo_url}" alt="${claim.food_listings.title}" class="w-20 h-20 object-cover rounded-lg ml-4">` : 
                                '<div class="w-20 h-20 bg-gray-200 rounded-lg ml-4 flex items-center justify-center text-gray-400 text-xs">No Photo</div>'
                            }
                        </div>
                        
                        ${canCancelClaim(claim.status) ? 
                            `<div class="mt-3">
                                <button onclick="cancelClaim('${claim.id}')" 
                                        class="px-3 py-1 text-sm text-red-600 hover:text-red-800 border border-red-300 rounded hover:bg-red-50 transition-colors">
                                    Cancel Claim
                                </button>
                            </div>` : ''
                        }
                    </div>
                `).join('');
                
                // Make cancelClaim function globally available
                window.cancelClaim = async (claimId) => {
                    try {
                        const { cancelClaim } = await import('./claims.js');
                        const result = await cancelClaim(claimId);
                        if (result.success) {
                            // Reload claims
                            loadClaimsSummary();
                            showSuccess('Claim cancelled successfully');
                        } else {
                            showError(result.error);
                        }
                    } catch (error) {
                        showError('Failed to cancel claim');
                    }
                };
            }
        }
        
    } catch (error) {
        console.error('Error loading detailed claims:', error);
        const claimsContent = document.getElementById('claims-content');
        if (claimsContent) {
            claimsContent.innerHTML = '<p class="text-red-500">Failed to load claims</p>';
        }
    }
}

// Initialize app when DOM is loaded
document.addEventListener('DOMContentLoaded', initApp);