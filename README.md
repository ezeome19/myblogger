User Endpoints
POST /auth/signup: Register a new user.
POST /auth/signin: Log in an existing user.
POST /auth/signout: Log out a user.
GET /users/{id}: Retrieve a user's profile information.
PUT /users/{id}: Update a user's profile information.
DELETE /users/{id}: Delete a user's account. 

Post Endpoints
POST /posts: Create a new blog post.
GET /posts: Retrieve a list of all blog posts, possibly with pagination and sorting options.
GET /posts/{id}: Retrieve a single blog post by its ID.
PUT /posts/{id}: Update an existing blog post.
DELETE /posts/{id}: Delete a blog post.
POST /posts/{id}/comments: Add a comment to a specific post. 

Category/Tag Endpoints
GET /categories: Retrieve a list of all categories.
POST /categories: Create a new category.
PUT /categories/{id}: Update an existing category.
DELETE /categories/{id}: Delete a category. 

Search and Sorting Endpoints
GET /posts/search: Search for posts based on parameters like title, category
GET /posts/sorted: Retrieve posts sorted by criteria like date or popularity.

## Deploying on Render

Create a Node.js Web Service for this repository in the Render dashboard. Set the
build command to `npm ci` and the start command to `npm start`. Configure these
environment variables in the service settings:

- Required: `MONGO_URI` (a MongoDB connection string reachable from Render) and
  `JWT_PRIVATE_KEY` (a long, random secret used to sign authentication tokens).
- For email features: `ADMIN_EMAIL` and `ADMIN_EMAIL_PASS`. Optionally set
  `SENDER_NAME`.
- For password-reset links, set `APP_URL` to the public site URL. If omitted,
  the app uses Render's `RENDER_EXTERNAL_URL`.

Render supplies `PORT` automatically. No Render Blueprint or config files are
required; the app reads its settings directly from environment variables.