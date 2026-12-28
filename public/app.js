// Use the same origin as the page and the API prefix mounted by Express.
const API_BASE = `${window.location.origin}/api`;

// State Management
let currentUser = null;
let authToken = sessionStorage.getItem('authToken');
let currentSection = 'public';
let _heartbeatInterval = null; // tracks the session-check timer
const PUBLIC_PAGE_SIZE = 12;
const COMMENT_PAGE_SIZE = 12;
let publicCursor = null;
let publicHasMore = false;
let publicLoading = false;
let publicRequestId = 0;
let publicSearchTimeout = null;
let publicLoadObserver = null;
let publicRetryRequired = false;
let activeCommentPostId = null;
let commentCursor = null;
let commentHasMore = false;
let commentsLoading = false;
let commentRequestId = 0;
let loadedComments = [];
let commentLoadObserver = null;
let commentRetryRequired = false;

// --- Session Heartbeat ---
// Polls the server every 30 s while the user is logged in.
// If the server returns 401 it means another tab logged in and killed
// this session, so we force-logout immediately.
function startHeartbeat() {
    stopHeartbeat(); // ensure only one interval runs at a time
    _heartbeatInterval = setInterval(async () => {
        if (!authToken) { stopHeartbeat(); return; }
        try {
            const res = await fetch(`${API_BASE}/users/me`, {
                headers: { 'x-auth-token': authToken }
            });
            if (res.status === 401) {
                stopHeartbeat();
                authToken = null;
                currentUser = null;
                sessionStorage.removeItem('authToken');
                updateUIForGuestUser();
                showSection('public');
                showToast('Your session was replaced by a new login. Please log in again.', 'error');
            }
        } catch (_) { /* ignore transient network errors */ }
    }, 30000); // every 30 seconds
}

function stopHeartbeat() {
    if (_heartbeatInterval) {
        clearInterval(_heartbeatInterval);
        _heartbeatInterval = null;
    }
}

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    // Check if arriving from a password-reset email link: ?reset=TOKEN
    const urlParams = new URLSearchParams(window.location.search);
    const resetToken = urlParams.get('reset');
    if (resetToken) {
        // Remove the query param from the URL without reloading
        window.history.replaceState({}, document.title, window.location.pathname);
        // Open the modal at Step 2 with the token pre-filled
        showForgotPasswordModal();
        document.getElementById('forgotPasswordStep1').style.display = 'none';
        document.getElementById('forgotPasswordStep2').style.display = 'block';
        document.getElementById('resetToken').value = resetToken;
    } else if (authToken) {
        validateToken();
    }
    showSection('public');

    const loadMoreButton = document.getElementById('loadMorePosts');
    if (loadMoreButton && 'IntersectionObserver' in window) {
        publicLoadObserver = new IntersectionObserver(entries => {
            if (entries.some(entry => entry.isIntersecting)) {
                loadMorePublicPosts();
            }
        }, { rootMargin: '250px' });
        publicLoadObserver.observe(loadMoreButton);
    }
});

// No cross-tab session sync needed — each tab uses sessionStorage (tab-isolated).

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
            sessionStorage.setItem('authToken', authToken);
            await loadCurrentUser();
            startHeartbeat(); // begin monitoring this session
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
            startHeartbeat(); // token is still valid — start heartbeat
            if (currentSection === 'login' || currentSection === 'signup') {
                showSection('my-posts');
            }
        } else if (response.status === 401) {
            // Session was invalidated server-side (another login replaced it)
            stopHeartbeat();
            authToken = null;
            currentUser = null;
            sessionStorage.removeItem('authToken');
            updateUIForGuestUser();
            showSection('public');
            showToast('Your session has expired or was replaced. Please log in again.', 'error');
        } else {
            logout('Session invalid. Please log in again.');
        }
    } catch (error) {
        logout('Network error. Please log in again.');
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

async function logout(reason) {
    stopHeartbeat(); // stop polling before any async work
    // Notify server to invalidate session (best-effort)
    if (authToken) {
        try {
            await fetch(`${API_BASE}/users/session`, {
                method: 'DELETE',
                headers: { 'x-auth-token': authToken }
            });
        } catch (_) { /* ignore network errors on logout */ }
    }

    authToken = null;
    currentUser = null;
    sessionStorage.removeItem('authToken');
    updateUIForGuestUser();
    showSection('public');
    const msg = reason || 'Logged out successfully';
    showToast(msg, reason ? 'error' : 'success');
}

function updateUIForAuthenticatedUser() {
    document.querySelectorAll('.auth-only').forEach(el => el.style.display = '');
    document.querySelectorAll('.guest-only').forEach(el => el.style.display = 'none');
}

function updateUIForGuestUser() {
    document.querySelectorAll('.auth-only').forEach(el => el.style.display = 'none');
    document.querySelectorAll('.guest-only').forEach(el => el.style.display = '');
}

function toggleMenu() {
    const menu = document.getElementById('navMenu');
    if (menu) menu.classList.toggle('open');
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
    await fetchPublicPosts(false);
}

async function loadMorePublicPosts() {
    await fetchPublicPosts(true);
}

async function fetchPublicPosts(append) {
    if (append && (publicLoading || !publicHasMore || !publicCursor)) return;

    const requestId = append ? publicRequestId : ++publicRequestId;
    const container = document.getElementById('publicPostsContainer');
    const status = document.getElementById('publicFeedStatus');

    if (!append) {
        publicCursor = null;
        publicHasMore = false;
        publicRetryRequired = false;
        container.replaceChildren();
        status.textContent = 'Loading posts...';
    } else {
        publicRetryRequired = false;
    }

    publicLoading = true;
    updatePublicPaginationControls();

    const params = new URLSearchParams({ limit: String(PUBLIC_PAGE_SIZE) });
    const titleInput = document.getElementById('searchTitle');
    const authorInput = document.getElementById('searchAuthor');
    const title = titleInput ? titleInput.value.trim() : '';
    const author = authorInput ? authorInput.value.trim() : '';
    if (title) params.set('title', title);
    if (author) params.set('author', author);
    if (append) params.set('cursor', publicCursor);

    try {
        const response = await fetch(`${API_BASE}/public?${params.toString()}`);
        if (!response.ok) {
            throw new Error(`Public posts request failed with status ${response.status}`);
        }
        const data = await response.json();
        if (!Array.isArray(data.posts) || typeof data.hasMore !== 'boolean' ||
            (data.hasMore && typeof data.nextCursor !== 'string')) {
            throw new Error('Unexpected response from the public posts endpoint');
        }
        if (requestId !== publicRequestId) return;

        displayPublicPosts(data.posts, append);
        publicCursor = data.nextCursor || null;
        publicHasMore = data.hasMore && Boolean(publicCursor);
        publicRetryRequired = false;
        status.textContent = '';
    } catch (error) {
        if (requestId === publicRequestId) {
            console.error('Error loading public posts:', error);
            if (append) publicRetryRequired = true;
            status.textContent = 'Could not load posts. Please try again.';
            showToast('Error loading public posts', 'error');
        }
    } finally {
        if (requestId === publicRequestId) {
            publicLoading = false;
            updatePublicPaginationControls();
        }
    }
}

async function filterPublicPosts() {
    clearTimeout(publicSearchTimeout);
    publicSearchTimeout = setTimeout(() => fetchPublicPosts(false), 250);
}

function updatePublicPaginationControls() {
    const button = document.getElementById('loadMorePosts');
    if (!button) return;

    button.hidden = !publicHasMore;
    button.disabled = publicLoading;
    button.textContent = publicLoading ? 'Loading posts...' : 'Load more posts';

    if (publicLoadObserver && publicHasMore && !publicLoading && !publicRetryRequired) {
        publicLoadObserver.unobserve(button);
        publicLoadObserver.observe(button);
    }
}

function displayPublicPosts(posts, append = false) {
    const container = document.getElementById('publicPostsContainer');

    if (posts.length === 0 && !append) {
        container.innerHTML = `
            <div class="empty-state">
                <h3>No Public Posts Found</h3>
                <p>Be the first to share your thoughts with the world!</p>
            </div>
        `;
        return;
    }

    const markup = posts.map(post => `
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

    if (append) {
        container.insertAdjacentHTML('beforeend', markup);
    } else {
        container.innerHTML = markup;
    }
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
    const requestId = ++commentRequestId;
    activeCommentPostId = null;
    commentCursor = null;
    commentHasMore = false;
    commentsLoading = false;
    loadedComments = [];
    commentRetryRequired = false;
    if (commentLoadObserver) commentLoadObserver.disconnect();

    try {
        let post;
        if (isPublic) {
            const postResponse = await fetch(`${API_BASE}/public/${postId}`);
            if (postResponse.status === 404) {
                showToast('Post not found', 'error');
                return;
            }
            if (!postResponse.ok) {
                throw new Error(`Post request failed with status ${postResponse.status}`);
            }
            post = await postResponse.json();
        } else {
            const postResponse = await fetch(`${API_BASE}/posts`, {
                headers: { 'x-auth-token': authToken }
            });
            if (!postResponse.ok) {
                throw new Error(`Post request failed with status ${postResponse.status}`);
            }
            const posts = await postResponse.json();
            post = posts.find(item => item._id === postId);
        }

        if (!post) {
            showToast('Post not found', 'error');
            return;
        }

        const params = new URLSearchParams({
            post: postId,
            limit: String(COMMENT_PAGE_SIZE)
        });
        const commentsResponse = await fetch(`${API_BASE}/comments?${params.toString()}`);
        if (!commentsResponse.ok) {
            throw new Error(`Comments request failed with status ${commentsResponse.status}`);
        }
        const commentsData = await commentsResponse.json();
        if (!Array.isArray(commentsData.comments) || typeof commentsData.hasMore !== 'boolean' ||
            (commentsData.hasMore && typeof commentsData.nextCursor !== 'string')) {
            throw new Error('Unexpected response from the comments endpoint');
        }
        if (requestId !== commentRequestId) return;

        activeCommentPostId = postId;
        commentCursor = commentsData.nextCursor || null;
        commentHasMore = commentsData.hasMore && Boolean(commentCursor);
        loadedComments = commentsData.comments;
        displayPostWithComments(post, loadedComments, commentHasMore);
    } catch (error) {
        if (requestId !== commentRequestId) return;
        console.error('Error loading post:', error);
        showToast('Error loading post', 'error');
    }
}

function displayPostWithComments(post, comments, hasMore) {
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
                <h3 id="commentsHeading">💬 Comments (${comments.length}${hasMore ? '+' : ''})</h3>
                
                ${authToken && post.category === 'public' ? `
                    <div class="comment-form">
                        <textarea id="newCommentContent" maxlength="150" placeholder="Write a comment..."></textarea>
                        <button class="btn btn-primary" onclick="addComment('${post._id}')">Post Comment</button>
                    </div>
                ` : ''}
                
                <div id="commentsContainer">
                    ${comments.length === 0
                        ? '<p class="comment-empty">No comments yet. Be the first to comment!</p>'
                        : comments.map(comment => renderComment(comment, post._id)).join('')}
                </div>
                <p id="commentsFeedStatus" class="feed-status" role="status" aria-live="polite"></p>
                <button id="loadMoreComments" class="btn load-more-button" type="button"
                    ${hasMore ? '' : 'hidden'} onclick="loadMoreComments()">Load more comments</button>
            </div>
        </div>
    `;

    document.getElementById('viewPostContent').innerHTML = content;
    document.getElementById('viewPostModal').style.display = 'block';

    const button = document.getElementById('loadMoreComments');
    const modalContent = document.querySelector('#viewPostModal .modal-content');
    if (button && modalContent && 'IntersectionObserver' in window && hasMore) {
        commentLoadObserver = new IntersectionObserver(entries => {
            if (entries.some(entry => entry.isIntersecting)) {
                loadMoreComments();
            }
        }, { root: modalContent, rootMargin: '120px' });
        commentLoadObserver.observe(button);
    }
}

function renderComment(comment, postId) {
    return `
        <div class="comment-item" id="comment-${comment._id}">
            <div class="comment-author">👤 User</div>
            <div class="comment-content">${escapeHtml(comment.content)}</div>
            ${authToken && currentUser && comment.user === currentUser._id ? `
                <div class="comment-actions">
                    <button class="btn btn-secondary" onclick="editComment('${comment._id}', '${postId}')">Edit</button>
                    <button class="btn btn-danger" onclick="deleteComment('${comment._id}', '${postId}')">Delete</button>
                </div>
            ` : ''}
        </div>
    `;
}

async function loadMoreComments() {
    if (commentsLoading || !commentHasMore || !commentCursor || !activeCommentPostId) return;

    const postId = activeCommentPostId;
    const requestId = commentRequestId;
    const params = new URLSearchParams({
        post: postId,
        limit: String(COMMENT_PAGE_SIZE),
        cursor: commentCursor
    });

    commentsLoading = true;
    commentRetryRequired = false;
    updateCommentPaginationControls();
    document.getElementById('commentsFeedStatus').textContent = 'Loading comments...';

    try {
        const response = await fetch(`${API_BASE}/comments?${params.toString()}`);
        if (!response.ok) {
            throw new Error(`Comments request failed with status ${response.status}`);
        }
        const data = await response.json();
        if (!Array.isArray(data.comments) || typeof data.hasMore !== 'boolean' ||
            (data.hasMore && typeof data.nextCursor !== 'string')) {
            throw new Error('Unexpected response from the comments endpoint');
        }
        if (requestId !== commentRequestId || postId !== activeCommentPostId) return;

        const container = document.getElementById('commentsContainer');
        if (loadedComments.length === 0) container.replaceChildren();
        container.insertAdjacentHTML('beforeend', data.comments.map(comment => renderComment(comment, postId)).join(''));
        loadedComments = loadedComments.concat(data.comments);
        commentCursor = data.nextCursor || null;
        commentHasMore = data.hasMore && Boolean(commentCursor);
        commentRetryRequired = false;
        document.getElementById('commentsHeading').textContent =
            `💬 Comments (${loadedComments.length}${commentHasMore ? '+' : ''})`;
        document.getElementById('commentsFeedStatus').textContent = '';
    } catch (error) {
        if (requestId === commentRequestId && postId === activeCommentPostId) {
            console.error('Error loading more comments:', error);
            commentRetryRequired = true;
            document.getElementById('commentsFeedStatus').textContent = 'Could not load comments. Please try again.';
            showToast('Error loading comments', 'error');
        }
    } finally {
        if (requestId === commentRequestId && postId === activeCommentPostId) {
            commentsLoading = false;
            updateCommentPaginationControls();
        }
    }
}

function updateCommentPaginationControls() {
    const button = document.getElementById('loadMoreComments');
    if (!button) return;

    button.hidden = !commentHasMore;
    button.disabled = commentsLoading;
    button.textContent = commentsLoading ? 'Loading comments...' : 'Load more comments';

    if (commentLoadObserver && commentHasMore && !commentsLoading && !commentRetryRequired) {
        commentLoadObserver.unobserve(button);
        commentLoadObserver.observe(button);
    }
}

function closeViewPostModal() {
    commentRequestId++;
    activeCommentPostId = null;
    if (commentLoadObserver) {
        commentLoadObserver.disconnect();
        commentLoadObserver = null;
    }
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

    // If the user is logged in, pre-fill and lock the email field to their account
    const emailInput = document.getElementById('resetEmail');
    if (currentUser && currentUser.email) {
        emailInput.value = currentUser.email;
        emailInput.readOnly = true;
        emailInput.style.opacity = '0.7';
        emailInput.style.cursor = 'not-allowed';
    } else {
        emailInput.value = '';
        emailInput.readOnly = false;
        emailInput.style.opacity = '';
        emailInput.style.cursor = '';
    }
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
    document.getElementById('updateProfileModal').style.display = 'block';
}

function closeUpdateProfileModal() {
    document.getElementById('updateProfileModal').style.display = 'none';
}

// Update name and email via PUT /api/users/profile
async function updateProfile(event) {
    event.preventDefault();
    const name = document.getElementById('updateName').value.trim();
    const email = document.getElementById('updateEmail').value.trim();

    try {
        const response = await fetch(`${API_BASE}/users/profile`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'x-auth-token': authToken
            },
            body: JSON.stringify({ name, email })
        });

        if (response.ok) {
            const data = await response.json();
            // Refresh in-memory user so the profile page reflects changes immediately
            currentUser = { ...currentUser, name: data.user.name, email: data.user.email };
            showToast('Profile updated successfully!', 'success');
            closeUpdateProfileModal();
            loadUserProfile();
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
        const response = await fetch(`${API_BASE}/users/${currentUser._id}/request-deletion`, {
            method: 'POST',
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
        const response = await fetch(`${API_BASE}/users/forgot-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email })
        });

        if (response.ok) {
            // Close the modal — step 2 only opens when the user clicks the link in their email
            closeForgotPasswordModal();
            showToast('Recovery email sent! Check your inbox and click the link to reset your password.', 'success');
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
        const response = await fetch(`${API_BASE}/users/reset-password/${token}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: newPassword })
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