// API Base URL
const API_BASE = 'http://localhost:8080/api';

// State Management
let currentUser = null;
let authToken = localStorage.getItem('authToken');
let currentSection = 'public';

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    if (authToken) {
        validateToken();
    } else {
        showSection('public');
    }
    loadPublicPosts();
});

// Authentication Functions
async function signup(event) {
    event.preventDefault();
    const name = document.getElementById('signupName').value;
    const email = document.getElementById('signupEmail').value;
    const password = document.getElementById('signupPassword').value;

    try {
        const response = await fetch(`${API_BASE}/signup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, password })
        });

        if (response.ok) {
            showToast('Account created successfully! Please login.', 'success');
            showSection('login');
            document.getElementById('signupForm').reset();
        } else {
            const error = await response.text();
            showToast(error || 'Signup failed', 'error');
        }
    } catch (error) {
        showToast('Network error. Please try again.', 'error');
    }
}

async function login(event) {
    event.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;

    try {
        const response = await fetch(`${API_BASE}/users`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        if (response.ok) {
            const data = await response.json();
            authToken = data.token;
            localStorage.setItem('authToken', authToken);
            await loadCurrentUser();
            showToast('Login successful!', 'success');
            showSection('my-posts');
            document.getElementById('loginForm').reset();
        } else {
            const error = await response.text();
            showToast(error || 'Login failed', 'error');
        }
    } catch (error) {
        showToast('Network error. Please try again.', 'error');
    }
}

async function validateToken() {
    try {
        const response = await fetch(`${API_BASE}/users/me`, {
            headers: { 'x-auth-token': authToken }
        });

        if (response.ok) {
            currentUser = await response.json();
            updateUIForAuthenticatedUser();
            if (currentSection === 'login' || currentSection === 'signup') {
                showSection('my-posts');
            }
        } else {
            logout();
        }
    } catch (error) {
        logout();
    }
}

async function loadCurrentUser() {
    try {
        const response = await fetch(`${API_BASE}/users/me`, {
            headers: { 'x-auth-token': authToken }
        });

        if (response.ok) {
            currentUser = await response.json();
            updateUIForAuthenticatedUser();
        }
    } catch (error) {
        console.error('Error loading user:', error);
    }
}

function logout() {
    authToken = null;
    currentUser = null;
    localStorage.removeItem('authToken');
    updateUIForGuestUser();
    showSection('public');
    showToast('Logged out successfully', 'success');
}

function updateUIForAuthenticatedUser() {
    document.querySelectorAll('.auth-only').forEach(el => el.style.display = '');
    document.querySelectorAll('.guest-only').forEach(el => el.style.display = 'none');
}

function updateUIForGuestUser() {
    document.querySelectorAll('.auth-only').forEach(el => el.style.display = 'none');
    document.querySelectorAll('.guest-only').forEach(el => el.style.display = '');
}

// Section Navigation
function showSection(section) {
    currentSection = section;
    document.querySelectorAll('.section').forEach(s => s.style.display = 'none');

    const sectionMap = {
        'login': 'login-section',
        'signup': 'signup-section',
        'public': 'public-section',
        'my-posts': 'my-posts-section',
        'profile': 'profile-section'
    };

    const sectionId = sectionMap[section];
    if (sectionId) {
        document.getElementById(sectionId).style.display = 'block';
    }

    if (section === 'my-posts') {
        loadMyPosts();
    } else if (section === 'public') {
        loadPublicPosts();
    } else if (section === 'profile') {
        loadUserProfile();
    }
}

// Public Posts Functions
async function loadPublicPosts() {
    try {
        const response = await fetch(`${API_BASE}/public`);
        const data = await response.json();
        displayPublicPosts(data.posts || []);
    } catch (error) {
        showToast('Error loading public posts', 'error');
    }
}

async function filterPublicPosts() {
    const title = document.getElementById('searchTitle').value;
    const author = document.getElementById('searchAuthor').value;

    let url = `${API_BASE}/public?`;
    if (title) url += `title=${encodeURIComponent(title)}&`;
    if (author) url += `author=${encodeURIComponent(author)}`;

    try {
        const response = await fetch(url);
        const data = await response.json();
        displayPublicPosts(data.posts || []);
    } catch (error) {
        showToast('Error filtering posts', 'error');
    }
}

function displayPublicPosts(posts) {
    const container = document.getElementById('publicPostsContainer');

    if (posts.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <h3>No Public Posts Found</h3>
                <p>Be the first to share your thoughts with the world!</p>
            </div>
        `;
        return;
    }

    container.innerHTML = posts.map(post => `
        <div class="post-card" onclick="viewPost('${post._id}', true)">
            <div class="post-header">
                <div>
                    <h3 class="post-title">${escapeHtml(post.title)}</h3>
                    <div class="post-meta">
                        <span class="post-author">👤 ${escapeHtml(post.author)}</span>
                        <span>📅 ${formatDate(post.createdAt)}</span>
                    </div>
                </div>
                <span class="post-badge badge-public">Public</span>
            </div>
            <p class="post-content">${escapeHtml(post.content)}</p>
        </div>
    `).join('');
}

// My Posts Functions
async function loadMyPosts() {
    if (!authToken) {
        showSection('login');
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/posts`, {
            headers: { 'x-auth-token': authToken }
        });

        if (response.ok) {
            const posts = await response.json();
            displayMyPosts(posts);
        } else {
            showToast('Error loading your posts', 'error');
        }
    } catch (error) {
        showToast('Network error', 'error');
    }
}

function displayMyPosts(posts) {
    const container = document.getElementById('myPostsContainer');

    if (posts.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <h3>No Posts Yet</h3>
                <p>Start sharing your thoughts by creating your first post!</p>
                <button class="btn btn-primary" onclick="showCreatePostModal()">Create Post</button>
            </div>
        `;
        return;
    }

    container.innerHTML = posts.map(post => `
        <div class="post-card">
            <div class="post-header">
                <div>
                    <h3 class="post-title">${escapeHtml(post.title)}</h3>
                    <div class="post-meta">
                        <span class="post-author">👤 ${escapeHtml(post.author)}</span>
                        <span>📅 ${formatDate(post.createdAt)}</span>
                    </div>
                </div>
                <span class="post-badge badge-${post.category}">${post.category}</span>
            </div>
            <p class="post-content">${escapeHtml(post.content)}</p>
            <div class="post-actions">
                <button class="btn btn-secondary" onclick="editPost('${post._id}')">✏️ Edit</button>
                <button class="btn btn-danger" onclick="deletePost('${post._id}')">🗑️ Delete</button>
                ${post.category === 'public' ? `<button class="btn btn-primary" onclick="viewPost('${post._id}', true)">💬 Comments</button>` : ''}
            </div>
        </div>
    `).join('');
}

// Post Modal Functions
function showCreatePostModal() {
    if (!authToken) {
        showSection('login');
        return;
    }

    document.getElementById('modalTitle').textContent = 'Create New Post';
    document.getElementById('postForm').reset();
    document.getElementById('postId').value = '';
    document.getElementById('postModal').style.display = 'block';
}

function closePostModal() {
    document.getElementById('postModal').style.display = 'none';
}

async function savePost(event) {
    event.preventDefault();

    const postId = document.getElementById('postId').value;
    const title = document.getElementById('postTitle').value;
    const content = document.getElementById('postContent').value;
    const author = document.getElementById('postAuthor').value;
    const category = document.getElementById('postCategory').value;

    const postData = { title, content, author, category };

    try {
        const url = postId ? `${API_BASE}/posts/${postId}` : `${API_BASE}/posts`;
        const method = postId ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method,
            headers: {
                'Content-Type': 'application/json',
                'x-auth-token': authToken
            },
            body: JSON.stringify(postData)
        });

        if (response.ok) {
            showToast(postId ? 'Post updated!' : 'Post created!', 'success');
            closePostModal();
            loadMyPosts();
        } else {
            const error = await response.text();
            showToast(error || 'Failed to save post', 'error');
        }
    } catch (error) {
        showToast('Network error', 'error');
    }
}

async function editPost(postId) {
    try {
        const response = await fetch(`${API_BASE}/posts`, {
            headers: { 'x-auth-token': authToken }
        });

        if (response.ok) {
            const posts = await response.json();
            const post = posts.find(p => p._id === postId);

            if (post) {
                document.getElementById('modalTitle').textContent = 'Edit Post';
                document.getElementById('postId').value = post._id;
                document.getElementById('postTitle').value = post.title;
                document.getElementById('postContent').value = post.content;
                document.getElementById('postAuthor').value = post.author;
                document.getElementById('postCategory').value = post.category;
                document.getElementById('postModal').style.display = 'block';
            }
        }
    } catch (error) {
        showToast('Error loading post', 'error');
    }
}

async function deletePost(postId) {
    if (!confirm('Are you sure you want to delete this post?')) return;

    try {
        const response = await fetch(`${API_BASE}/posts/${postId}`, {
            method: 'DELETE',
            headers: { 'x-auth-token': authToken }
        });

        if (response.ok) {
            showToast('Post deleted successfully', 'success');
            loadMyPosts();
        } else {
            const error = await response.text();
            showToast(error || 'Failed to delete post', 'error');
        }
    } catch (error) {
        showToast('Network error', 'error');
    }
}

// View Post with Comments
async function viewPost(postId, isPublic) {
    try {
        // Load post details
        const postUrl = isPublic ? `${API_BASE}/public` : `${API_BASE}/posts`;
        const headers = isPublic ? {} : { 'x-auth-token': authToken };

        const postResponse = await fetch(postUrl, { headers });
        const postsData = await postResponse.json();
        const posts = isPublic ? postsData.posts : postsData;
        const post = posts.find(p => p._id === postId);

        if (!post) {
            showToast('Post not found', 'error');
            return;
        }

        // Load comments
        const commentsResponse = await fetch(`${API_BASE}/comments`);
        const allComments = await commentsResponse.json();
        const postComments = allComments.filter(c => c.post && c.post._id === postId);

        displayPostWithComments(post, postComments);
    } catch (error) {
        showToast('Error loading post', 'error');
    }
}

function displayPostWithComments(post, comments) {
    const content = `
        <div class="post-detail">
            <div class="post-header">
                <h2>${escapeHtml(post.title)}</h2>
                <span class="post-badge badge-${post.category}">${post.category}</span>
            </div>
            <div class="post-meta">
                <span class="post-author">👤 ${escapeHtml(post.author)}</span>
                <span>📅 ${formatDate(post.createdAt)}</span>
            </div>
            <div class="post-content" style="display: block; -webkit-line-clamp: unset;">
                ${escapeHtml(post.content)}
            </div>
            
            <div class="comments-section">
                <h3>💬 Comments (${comments.length})</h3>
                
                ${authToken && post.category === 'public' ? `
                    <div class="comment-form">
                        <textarea id="newCommentContent" placeholder="Write a comment..."></textarea>
                        <button class="btn btn-primary" onclick="addComment('${post._id}')">Post Comment</button>
                    </div>
                ` : ''}
                
                <div id="commentsContainer">
                    ${comments.length === 0 ? '<p style="color: var(--gray-500); text-align: center; padding: 2rem;">No comments yet. Be the first to comment!</p>' : ''}
                    ${comments.map(comment => `
                        <div class="comment-item" id="comment-${comment._id}">
                            <div class="comment-author">👤 User</div>
                            <div class="comment-content">${escapeHtml(comment.content)}</div>
                            ${authToken && currentUser && comment.user === currentUser._id ? `
                                <div class="comment-actions">
                                    <button class="btn btn-secondary" onclick="editComment('${comment._id}', '${post._id}')">Edit</button>
                                    <button class="btn btn-danger" onclick="deleteComment('${comment._id}', '${post._id}')">Delete</button>
                                </div>
                            ` : ''}
                        </div>
                    `).join('')}
                </div>
            </div>
        </div>
    `;

    document.getElementById('viewPostContent').innerHTML = content;
    document.getElementById('viewPostModal').style.display = 'block';
}

function closeViewPostModal() {
    document.getElementById('viewPostModal').style.display = 'none';
}

// Comment Functions
async function addComment(postId) {
    const content = document.getElementById('newCommentContent').value.trim();

    if (!content) {
        showToast('Please enter a comment', 'warning');
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/comments`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-auth-token': authToken
            },
            body: JSON.stringify({
                content,
                user: currentUser._id,
                post: postId
            })
        });

        if (response.ok) {
            showToast('Comment added!', 'success');
            document.getElementById('newCommentContent').value = '';
            viewPost(postId, true);
        } else {
            const error = await response.text();
            showToast(error || 'Failed to add comment', 'error');
        }
    } catch (error) {
        showToast('Network error', 'error');
    }
}

async function deleteComment(commentId, postId) {
    if (!confirm('Delete this comment?')) return;

    try {
        const response = await fetch(`${API_BASE}/comments/${commentId}`, {
            method: 'DELETE',
            headers: { 'x-auth-token': authToken }
        });

        if (response.ok) {
            showToast('Comment deleted', 'success');
            viewPost(postId, true);
        } else {
            const error = await response.text();
            showToast(error || 'Failed to delete comment', 'error');
        }
    } catch (error) {
        showToast('Network error', 'error');
    }
}

// Forgot Password Functions
function showForgotPasswordModal() {
    document.getElementById('forgotPasswordModal').style.display = 'block';
    document.getElementById('forgotPasswordStep1').style.display = 'block';
    document.getElementById('forgotPasswordStep2').style.display = 'none';
}

function closeForgotPasswordModal() {
    document.getElementById('forgotPasswordModal').style.display = 'none';
    document.getElementById('resetEmail').value = '';
    document.getElementById('resetToken').value = '';
    document.getElementById('newPassword').value = '';
    document.getElementById('confirmPassword').value = '';
}

// Profile Functions
async function loadUserProfile() {
    if (!authToken || !currentUser) return;

    document.getElementById('profileName').textContent = currentUser.name;
    document.getElementById('profileEmail').textContent = currentUser.email;
}

function showUpdateProfileModal() {
    document.getElementById('updateName').value = currentUser.name;
    document.getElementById('updateEmail').value = currentUser.email;
    document.getElementById('updateStep1').style.display = 'block';
    document.getElementById('updateStep2').style.display = 'none';
    document.getElementById('updateProfileModal').style.display = 'block';
}

function closeUpdateProfileModal() {
    document.getElementById('updateProfileModal').style.display = 'none';
}

async function requestProfileUpdate(event) {
    event.preventDefault();
    const name = document.getElementById('updateName').value;
    const email = document.getElementById('updateEmail').value;
    const password = document.getElementById('updatePassword').value;

    try {
        const response = await fetch(`${API_BASE}/users/${currentUser._id}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-auth-token': authToken
            },
            body: JSON.stringify({ name, email, password })
        });

        if (response.ok) {
            const data = await response.json();
            showToast('Verification email sent! Check console for token.', 'success');
            if (data.user.verificationToken) {
                console.log('Verification token:', data.user.verificationToken);
            }
            document.getElementById('updateStep1').style.display = 'none';
            document.getElementById('updateStep2').style.display = 'block';
        } else {
            const error = await response.text();
            showToast(error || 'Failed to send verification email', 'error');
        }
    } catch (error) {
        showToast('Network error', 'error');
    }
}

async function verifyProfileUpdate(event) {
    event.preventDefault();
    const token = document.getElementById('updateToken').value.trim();
    const name = document.getElementById('updateName').value;
    const email = document.getElementById('updateEmail').value;
    const password = document.getElementById('updatePassword').value;

    try {
        const response = await fetch(`${API_BASE}/users/verify/${token}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, password })
        });

        if (response.ok) {
            showToast('Profile updated! Please login with new credentials.', 'success');
            closeUpdateProfileModal();
            logout();
        } else {
            const error = await response.text();
            showToast(error || 'Failed to update profile', 'error');
        }
    } catch (error) {
        showToast('Network error', 'error');
    }
}

async function requestAccountDeletion() {
    if (!confirm('Are you sure you want to request account deletion? This will send a request to the administrator.')) {
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/users/${currentUser._id}`, {
            method: 'DELETE',
            headers: { 'x-auth-token': authToken }
        });

        if (response.ok) {
            const data = await response.json();
            showToast(data.message || 'Deletion request sent to administrator', 'success');
        } else {
            const error = await response.text();
            showToast(error || 'Failed to request account deletion', 'error');
        }
    } catch (error) {
        showToast('Network error', 'error');
    }
}

async function requestPasswordReset(event) {
    event.preventDefault();
    const email = document.getElementById('resetEmail').value;

    try {
        // Use placeholder ID 'forgot' for unauthenticated requests
        const response = await fetch(`${API_BASE}/users/forgot`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email })
        });

        if (response.ok) {
            const data = await response.json();
            showToast(data.message, 'success');

            // For testing/development, show the token in console
            if (data.user && data.user.verificationToken) {
                console.log('Password reset token:', data.user.verificationToken);
                showToast('Check console for reset token (development mode)', 'info');
            }

            document.getElementById('forgotPasswordStep1').style.display = 'none';
            document.getElementById('forgotPasswordStep2').style.display = 'block';
        } else {
            const error = await response.text();
            showToast(error || 'Error processing request', 'error');
        }
    } catch (error) {
        showToast('Network error. Please try again.', 'error');
    }
}

async function verifyPasswordReset(event) {
    event.preventDefault();
    const token = document.getElementById('resetToken').value.trim();
    const newPassword = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;

    // Validate passwords match
    if (newPassword !== confirmPassword) {
        showToast('Passwords do not match', 'error');
        return;
    }

    // Validate password length
    if (newPassword.length < 6) {
        showToast('Password must be at least 6 characters', 'error');
        return;
    }

    try {
        // Get email from the first step
        const email = document.getElementById('resetEmail').value;

        const response = await fetch(`${API_BASE}/users/verify/${token}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: email,
                password: newPassword,
                name: 'User' // We'll use a default name since we don't have it
            })
        });

        if (response.ok) {
            showToast('Password reset successful! Please login with your new password.', 'success');
            closeForgotPasswordModal();
            showSection('login');
        } else {
            const error = await response.text();
            showToast(error || 'Failed to reset password', 'error');
        }
    } catch (error) {
        showToast('Network error. Please try again.', 'error');
    }
}

// Utility Functions
function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast ${type}`;
    toast.style.display = 'block';

    setTimeout(() => {
        toast.style.display = 'none';
    }, 3000);
}

function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Close modals when clicking outside
window.onclick = function (event) {
    const postModal = document.getElementById('postModal');
    const viewModal = document.getElementById('viewPostModal');
    const forgotModal = document.getElementById('forgotPasswordModal');
    const updateModal = document.getElementById('updateProfileModal');

    if (event.target === postModal) {
        closePostModal();
    }
    if (event.target === viewModal) {
        closeViewPostModal();
    }
    if (event.target === forgotModal) {
        closeForgotPasswordModal();
    }
    if (event.target === updateModal) {
        closeUpdateProfileModal();
    }
}