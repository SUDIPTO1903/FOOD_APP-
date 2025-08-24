/**
 * Metrics and analytics for FoodShare app
 * Handles KPI calculations, charts, and data export
 */

import { getSupabase } from './supabase.js';

/**
 * Get impact metrics for the dashboard
 * @returns {Promise<Object>} Object with KPI values
 */
export async function getImpactMetrics() {
    try {
        const supabase = getSupabase();
        
        // Get delivered listings (completed deliveries)
        const { data: deliveredListings, error: deliveredError } = await supabase
            .from('food_listings')
            .select('servings, created_at')
            .eq('status', 'delivered');
        
        if (deliveredError) throw deliveredError;
        
        // Calculate KPIs
        const totalMeals = deliveredListings.reduce((sum, listing) => sum + listing.servings, 0);
        const foodSavedKg = totalMeals * 0.4; // 0.4 kg per serving
        const co2AvoidedKg = foodSavedKg * 2.5; // 2.5 kg CO2e per kg of food
        
        return {
            mealsDelivered: totalMeals,
            foodSavedKg: Math.round(foodSavedKg * 100) / 100,
            co2AvoidedKg: Math.round(co2AvoidedKg * 100) / 100
        };
        
    } catch (error) {
        console.error('Error getting impact metrics:', error);
        return {
            mealsDelivered: 0,
            foodSavedKg: 0,
            co2AvoidedKg: 0
        };
    }
}

/**
 * Get meals delivered per day for the last 30 days
 * @returns {Promise<Array>} Array of daily meal counts
 */
export async function getMealsPerDay() {
    try {
        const supabase = getSupabase();
        
        // Calculate date range (last 30 days)
        const endDate = new Date();
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 30);
        
        // Get delivered listings in date range
        const { data: deliveredListings, error } = await supabase
            .from('food_listings')
            .select('servings, updated_at')
            .eq('status', 'delivered')
            .gte('updated_at', startDate.toISOString())
            .lte('updated_at', endDate.toISOString());
        
        if (error) throw error;
        
        // Group by date and sum servings
        const dailyMeals = {};
        
        deliveredListings.forEach(listing => {
            const date = new Date(listing.updated_at).toISOString().split('T')[0];
            dailyMeals[date] = (dailyMeals[date] || 0) + listing.servings;
        });
        
        // Fill in missing dates with 0
        const result = [];
        for (let i = 0; i < 30; i++) {
            const date = new Date();
            date.setDate(date.getDate() - (29 - i));
            const dateStr = date.toISOString().split('T')[0];
            result.push({
                date: dateStr,
                meals: dailyMeals[dateStr] || 0
            });
        }
        
        return result;
        
    } catch (error) {
        console.error('Error getting meals per day:', error);
        return [];
    }
}

/**
 * Get current listing status distribution
 * @returns {Promise<Object>} Object with status counts
 */
export async function getStatusDistribution() {
    try {
        const supabase = getSupabase();
        
        const { data, error } = await supabase
            .from('food_listings')
            .select('status');
        
        if (error) throw error;
        
        // Count by status
        const statusCounts = {
            available: 0,
            claimed: 0,
            picked_up: 0,
            delivered: 0,
            cancelled: 0,
            expired: 0
        };
        
        data.forEach(listing => {
            if (statusCounts.hasOwnProperty(listing.status)) {
                statusCounts[listing.status]++;
            }
        });
        
        return statusCounts;
        
    } catch (error) {
        console.error('Error getting status distribution:', error);
        return {
            available: 0,
            claimed: 0,
            picked_up: 0,
            delivered: 0,
            cancelled: 0,
            expired: 0
        };
    }
}

/**
 * Get recent activity for the dashboard
 * @returns {Promise<Array>} Array of recent activities
 */
export async function getRecentActivity() {
    try {
        const supabase = getSupabase();
        
        // Get recent claims, deliveries, and listings
        const { data: claims, error: claimsError } = await supabase
            .from('claims')
            .select(`
                *,
                food_listings(title, photo_url),
                profiles!receiver_id(full_name)
            `)
            .order('created_at', { ascending: false })
            .limit(5);
        
        if (claimsError) throw claimsError;
        
        const { data: deliveries, error: deliveriesError } = await supabase
            .from('deliveries')
            .select(`
                *,
                claims(
                    food_listings(title, photo_url),
                    profiles!receiver_id(full_name)
                )
            `)
            .order('created_at', { ascending: false })
            .limit(5);
        
        if (deliveriesError) throw deliveriesError;
        
        const { data: listings, error: listingsError } = await supabase
            .from('food_listings')
            .select(`
                *,
                profiles!created_by(full_name)
            `)
            .order('created_at', { ascending: false })
            .limit(5);
        
        if (listingsError) throw listingsError;
        
        // Combine and sort by date
        const activities = [];
        
        claims.forEach(claim => {
            activities.push({
                type: 'claim',
                data: claim,
                timestamp: new Date(claim.created_at),
                description: `${claim.profiles.full_name || 'Anonymous'} claimed "${claim.food_listings.title}"`
            });
        });
        
        deliveries.forEach(delivery => {
            activities.push({
                type: 'delivery',
                data: delivery,
                timestamp: new Date(delivery.created_at),
                description: `Delivery ${delivery.status} for "${delivery.claims.food_listings.title}"`
            });
        });
        
        listings.forEach(listing => {
            activities.push({
                type: 'listing',
                data: listing,
                timestamp: new Date(listing.created_at),
                description: `${listing.profiles.full_name || 'Anonymous'} shared "${listing.title}"`
            });
        });
        
        // Sort by timestamp and take top 10
        return activities
            .sort((a, b) => b.timestamp - a.timestamp)
            .slice(0, 10);
        
    } catch (error) {
        console.error('Error getting recent activity:', error);
        return [];
    }
}

/**
 * Export data to CSV for the last 30 days
 * @returns {Promise<string>} CSV data as string
 */
export async function exportToCSV() {
    try {
        const supabase = getSupabase();
        
        // Calculate date range
        const endDate = new Date();
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 30);
        
        // Get all relevant data
        const { data: listings, error: listingsError } = await supabase
            .from('food_listings')
            .select(`
                *,
                profiles!created_by(full_name),
                claims(
                    *,
                    profiles!receiver_id(full_name)
                ),
                deliveries(
                    *,
                    profiles!volunteer_id(full_name)
                )
            `)
            .gte('created_at', startDate.toISOString())
            .lte('created_at', endDate.toISOString());
        
        if (listingsError) throw listingsError;
        
        // Create CSV content
        const csvRows = [
            // Header
            ['Date', 'Listing Title', 'Donor', 'Receiver', 'Volunteer', 'Status', 'Servings', 'Food Saved (kg)', 'CO2 Avoided (kg)']
        ];
        
        // Add data rows
        listings.forEach(listing => {
            const date = new Date(listing.created_at).toLocaleDateString();
            const title = listing.title;
            const donor = listing.profiles?.full_name || 'Anonymous';
            const receiver = listing.claims?.[0]?.profiles?.full_name || 'N/A';
            const volunteer = listing.deliveries?.[0]?.profiles?.full_name || 'N/A';
            const status = listing.status;
            const servings = listing.servings;
            const foodSaved = servings * 0.4;
            const co2Avoided = foodSaved * 2.5;
            
            csvRows.push([
                date,
                title,
                donor,
                receiver,
                volunteer,
                status,
                servings,
                foodSaved.toFixed(2),
                co2Avoided.toFixed(2)
            ]);
        });
        
        // Convert to CSV string
        return csvRows.map(row => 
            row.map(field => `"${field}"`).join(',')
        ).join('\n');
        
    } catch (error) {
        console.error('Error exporting to CSV:', error);
        throw error;
    }
}

/**
 * Export metrics data to CSV and trigger download
 */
export async function exportMetricsCSV() {
    try {
        // Get CSV data
        const csvData = await exportToCSV();
        
        // Create blob and download link
        const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        
        // Set link attributes
        link.setAttribute('href', url);
        link.setAttribute('download', `foodshare-impact-${new Date().toISOString().split('T')[0]}.csv`);
        link.style.visibility = 'hidden';
        
        // Append to document, click, and remove
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        // Show success message
        showSuccess('CSV exported successfully');
        
    } catch (error) {
        console.error('Error exporting CSV:', error);
        showError('Failed to export CSV');
    }
}

/**
 * Show error message
 * @param {string} message - Error message to display
 */
function showError(message) {
    showToast(message, 'error');
}

/**
 * Show success message
 * @param {string} message - Success message to display
 */
function showSuccess(message) {
    showToast(message, 'success');
}

/**
 * Show toast message
 * @param {string} message - Message to display
 * @param {string} type - Type of toast (success, error)
 */
function showToast(message, type) {
    const toastContainer = document.getElementById('toast-container');
    const toastContent = document.getElementById('toast-content');
    
    if (!toastContainer || !toastContent) return;
    
    // Set content and style
    toastContent.textContent = message;
    toastContent.className = type === 'error' 
        ? 'px-4 py-3 bg-red-100 text-red-700 rounded-md shadow-lg'
        : 'px-4 py-3 bg-green-100 text-green-700 rounded-md shadow-lg';
    
    // Show toast
    toastContainer.classList.remove('hidden');
    
    // Hide after 3 seconds
    setTimeout(() => {
        toastContainer.classList.add('hidden');
    }, 3000);
}


/**
 * Download CSV file
 * @param {string} csvContent - CSV content as string
 * @param {string} filename - Filename for download
 */
export function downloadCSV(csvContent, filename) {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    
    if (link.download !== undefined) {
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', filename);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
}

/**
 * Format activity timestamp for display
 * @param {Date} timestamp - Activity timestamp
 * @returns {string} Formatted time string
 */
export function formatActivityTime(timestamp) {
    const now = new Date();
    const diff = now - timestamp;
    
    const minutes = Math.floor(diff / (1000 * 60));
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    
    return timestamp.toLocaleDateString();
}

/**
 * Get activity icon based on type
 * @param {string} type - Activity type
 * @returns {string} Icon emoji
 */
export function getActivityIcon(type) {
    const icons = {
        'claim': '🟡',
        'delivery': '📦',
        'listing': '🍽️'
    };
    
    return icons[type] || '📝';
}

/**
 * Get activity color based on type
 * @param {string} type - Activity type
 * @returns {string} Tailwind CSS color class
 */
export function getActivityColor(type) {
    const colors = {
        'claim': 'text-yellow-600',
        'delivery': 'text-blue-600',
        'listing': 'text-green-600'
    };
    
    return colors[type] || 'text-gray-600';}

