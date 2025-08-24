/**
 * Supabase client wrapper for FoodShare app
 * Handles authentication, profiles, and database operations
 */

let supabase = null;
let authChangeCallback = null;

/**
 * Initialize Supabase client
 * @param {Object} config - Configuration object
 * @param {string} config.url - Supabase project URL
 * @param {string} config.anonKey - Supabase anonymous key
 */
export function initSupabase({ url, anonKey }) {
    if (!url || !anonKey) {
        throw new Error('Supabase URL and anonymous key are required');
    }
    
    supabase = window.supabase.createClient(url, anonKey);
    
    // Set up auth state listener
    supabase.auth.onAuthStateChange((event, session) => {
        if (authChangeCallback) {
            authChangeCallback(event, session);
        }
    });
    
    return supabase;
}

/**
 * Get current Supabase client instance
 * @returns {Object} Supabase client
 */
export function getSupabase() {
    if (!supabase) {
        throw new Error('Supabase not initialized. Call initSupabase() first.');
    }
    return supabase;
}

/**
 * Get current authenticated user
 * @returns {Object|null} User object or null if not authenticated
 */
export async function getUser() {
    try {
        const { data: { user }, error } = await supabase.auth.getUser();
        if (error) throw error;
        return user;
    } catch (error) {
        console.error('Error getting user:', error);
        return null;
    }
}

/**
 * Sign in with email and password
 * @param {string} email - User email
 * @param {string} password - User password
 * @returns {Object} Result object with success status and data/error
 */
export async function signIn(email, password) {
    try {
        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password
        });
        
        if (error) throw error;
        
        return { success: true, data };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Sign up with email and password
 * @param {string} email - User email
 * @param {string} password - User password
 * @returns {Object} Result object with success status and data/error
 */
export async function signUp(email, password) {
    try {
        const { data, error } = await supabase.auth.signUp({
            email,
            password
        });
        
        if (error) throw error;
        
        return { success: true, data };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Sign out current user
 * @returns {Object} Result object with success status
 */
export async function signOut() {
    try {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
        
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Get user profile from profiles table
 * @param {string} userId - User ID (optional, defaults to current user)
 * @returns {Object|null} Profile object or null if not found
 */
export async function getProfile(userId = null) {
    try {
        if (!userId) {
            const user = await getUser();
            if (!user) return null;
            userId = user.id;
        }
        
        const { data, error } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', userId)
            .single();
            
        if (error) throw error;
        
        return data;
    } catch (error) {
        console.error('Error getting profile:', error);
        return null;
    }
}

/**
 * Create or update user profile
 * @param {Object} profileData - Profile data to upsert
 * @returns {Object} Result object with success status and data/error
 */
export async function upsertProfile(profileData) {
    try {
        // First try to update the profile
        const { data: updateData, error: updateError } = await supabase
            .from('profiles')
            .update(profileData)
            .eq('id', profileData.id)
            .select()
            .single();
            
        if (!updateError) {
            return { success: true, data: updateData };
        }
        
        // If update fails (likely because the profile doesn't exist), try to insert
        const { data: insertData, error: insertError } = await supabase
            .from('profiles')
            .insert(profileData)
            .select()
            .single();
            
        if (insertError) {
            // If we get a duplicate key error, it means another request created the profile
            if (insertError.code === '23505') { // unique_violation
                // Try to fetch the existing profile
                const { data: existingProfile, error: fetchError } = await supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', profileData.id)
                    .single();
                    
                if (!fetchError) {
                    return { success: true, data: existingProfile };
                }
            }
            throw insertError;
        }
        
        return { success: true, data: insertData };
    } catch (error) {
        console.error('Error in upsertProfile:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Set auth state change callback
 * @param {Function} callback - Function to call on auth state changes
 */
export function onAuthChange(callback) {
    authChangeCallback = callback;
}

/**
 * Get food listings based on filters
 * @param {Object} filters - Filter options
 * @returns {Array} Array of food listings
 */
export async function getFoodListings(filters = {}) {
    try {
        let query = supabase
            .from('food_listings')
            .select('*, profiles!created_by(full_name)');
            
        if (filters.status) {
            query = query.eq('status', filters.status);
        }
        
        if (filters.vegetarian !== undefined) {
            query = query.eq('vegetarian', filters.vegetarian);
        }
        
        if (filters.createdBy) {
            query = query.eq('created_by', filters.createdBy);
        }
        
        const { data, error } = await query.order('created_at', { ascending: false });
        
        if (error) throw error;
        
        return data || [];
    } catch (error) {
        console.error('Error getting food listings:', error);
        return [];
    }
}

/**
 * Create new food listing
 * @param {Object} listingData - Food listing data
 * @returns {Object} Result object with success status and data/error
 */
export async function createFoodListing(listingData) {
    try {
        const { data, error } = await supabase
            .from('food_listings')
            .insert(listingData)
            .select()
            .single();
            
        if (error) throw error;
        
        return { success: true, data };
    } catch (error) {
        return { success: false, error: error.message };
    }
} 