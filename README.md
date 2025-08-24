# 🍽️ FoodShare MVP

A food sharing platform built with HTML, Tailwind CSS, Vanilla JavaScript, and Supabase. Connect donors with receivers to reduce food waste and help those in need.

## ✨ Features

- **🔐 Authentication**: User registration, login, and role-based access
- **🎭 Role Management**: Donor, Receiver, Volunteer, and Admin roles
- **🗺️ Interactive Maps**: Leaflet integration with OpenStreetMap for location selection
- **📸 Image Upload**: Client-side compression and Supabase storage integration
- **📱 Responsive Design**: Mobile-first design with Tailwind CSS
- **🔒 Security**: Row Level Security (RLS) policies for data protection
- **⚡ Real-time**: Supabase real-time subscriptions for live updates

## 🚀 Quick Start

### Prerequisites

- Supabase account and project
- Modern web browser
- Local development server (optional)

### Setup

1. **Clone or download the project files**
2. **Update Supabase credentials** in each HTML file:
   ```javascript
   window.__APP_CONFIG__ = {
       SUPABASE_URL: 'YOUR_SUPABASE_URL',
       SUPABASE_ANON_KEY: 'YOUR_SUPABASE_ANON_KEY'
   };
   ```

3. **Open `index.html` in your browser**
4. **Sign up** with a new email and password
5. **Choose your role** (donor, receiver, volunteer)
6. **Start using the platform!**

## 📁 File Structure

```
FOOD_APP/
├── index.html          # Login/signup page
├── dashboard.html      # Role-aware dashboard
├── listing.html        # Create/edit food listings
├── app.js             # Main application logic
├── supabase.js        # Supabase client wrapper
├── storage.js         # Image upload and storage
├── listings.js        # CRUD operations for listings
├── listing-app.js     # Listing page specific logic
└── README.md          # This file
```

## 🔧 Configuration

### Supabase Setup

1. **Create a new Supabase project**
2. **Run the SQL setup** (provided in the project)
3. **Create storage bucket** named `listing-photos`
4. **Enable realtime** for `food_listings` and `claims` tables
5. **Copy your project URL and anon key**

### Storage Bucket

Create a public storage bucket named `listing-photos` in your Supabase project:

```bash
# In Supabase Dashboard > Storage
# Create new bucket: listing-photos
# Set to public bucket
```

## 🎯 User Roles

### 🍕 Donor
- Create food listings with photos and location
- View and manage their listings
- Cancel listings when needed
- Set ready time and expiry time

### 🍽️ Receiver
- Browse available food listings
- Filter by dietary preferences
- View listing details and photos
- Claim food items

### 🚚 Volunteer
- View pickup tasks
- Help deliver food between donors and receivers
- Update delivery status

### 👑 Admin
- View impact dashboard
- Monitor platform usage
- Manage users and content

## 🗺️ Map Integration

The platform uses **Leaflet.js** with **OpenStreetMap** for free, open-source mapping:

- **Click to set location**: Users click on the map to set pickup coordinates
- **Reverse geocoding**: Automatically fills address fields
- **Current location**: "Use My Location" button for GPS coordinates
- **No API keys required**: Completely free mapping solution

## 📸 Image Handling

### Client-side Compression
- Images are compressed to max 1280px dimensions
- Target file size: <400KB
- Automatic format conversion to JPEG
- Quality optimization

### Storage
- Images uploaded to Supabase storage
- Unique filename generation
- Public URLs for easy access
- Automatic cleanup on listing deletion

## 🔒 Security Features

### Row Level Security (RLS)
- Users can only access their own data
- Role-based permissions enforced
- Secure by default design

### Authentication
- Supabase Auth integration
- Session management
- Protected routes and pages

## 🎨 UI/UX Features

### Responsive Design
- Mobile-first approach
- Tailwind CSS for styling
- Accessible form labels
- Error handling and validation

### User Experience
- Tab-based authentication forms
- Real-time form validation
- Loading states and feedback
- Success/error notifications

## 🧪 Testing

### Acceptance Tests

1. **New User Flow**
   - Sign up with email/password
   - Choose role (donor/receiver/volunteer)
   - Land on appropriate dashboard

2. **Donor Flow**
   - Create listing with photo + map location
   - Listing appears in "My Listings"
   - Cancel listing updates status

3. **Session Management**
   - Refresh keeps user logged in
   - Sign out returns to login page

## 🚀 Deployment

### Static Hosting
The app can be deployed to any static hosting service:

- **Netlify**: Drag and drop the folder
- **Vercel**: Connect your GitHub repository
- **GitHub Pages**: Push to a repository
- **AWS S3**: Upload files to S3 bucket

### Environment Variables
Update the Supabase configuration in each HTML file before deployment.

## 🔮 Future Enhancements

- **Push Notifications**: Real-time alerts for new listings
- **Advanced Filtering**: Distance-based search, dietary restrictions
- **Chat System**: Direct communication between users
- **Analytics Dashboard**: Usage statistics and insights
- **Mobile App**: React Native or Flutter app
- **Payment Integration**: Optional donation system

## 🐛 Troubleshooting

### Common Issues

1. **Map not loading**
   - Check internet connection
   - Verify Leaflet CSS/JS are loaded

2. **Image upload fails**
   - Check Supabase storage bucket exists
   - Verify bucket permissions are public

3. **Authentication errors**
   - Check Supabase credentials
   - Verify RLS policies are enabled

4. **Real-time not working**
   - Check realtime is enabled in Supabase
   - Verify publication includes required tables

### Debug Mode
Open browser console to see detailed error messages and logs.

## 📚 API Reference

### Supabase Functions

```javascript
// Authentication
signIn(email, password)
signUp(email, password)
signOut()
getUser()

// Profiles
getProfile()
upsertProfile(data)

// Listings
createListing(formData)
fetchMyListings()
cancelListing(id)
getAvailableListings(filters)

// Storage
processAndUploadImage(file)
deleteImage(imageUrl)
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

## 🆘 Support

For support and questions:
- Check the troubleshooting section
- Review Supabase documentation
- Open an issue on GitHub

---

**Built with ❤️ for reducing food waste and helping communities** 