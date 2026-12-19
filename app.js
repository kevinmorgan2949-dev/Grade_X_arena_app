/* ============================================
   GRADE X ARENA
   Application logic — repaired & deduplicated version
============================================ */

// 1. SUPABASE CONNECTION

const SUPABASE_URL = "https://vkojdzbhautxwcujmjiu.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_tbsTO1TPgn5KDoynYC8szQ_w69EiGJc";
const BUCKET_NAME = "Grade-x";

const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
);

// PDF.js worker
if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}


// ============================================
// 2. ELEMENTS
// ============================================

const authSection = document.getElementById("authSection");
const appSection = document.getElementById("appSection");

const authForm = document.getElementById("authForm");
const authTitle = document.getElementById("authTitle");
const authMessage = document.getElementById("authMessage");
const authSubmit = document.getElementById("authSubmit");
const authToggle = document.getElementById("authToggle");
const authStatus = document.getElementById("authStatus");

const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");

const studentEmail = document.getElementById("studentEmail");
const signOutBtn = document.getElementById("signOutBtn");

const uploadForm = document.getElementById("uploadForm");
const uploadBtn = document.getElementById("uploadBtn");
const uploadStatus = document.getElementById("uploadStatus");

const pdfList = document.getElementById("pdfList");
const searchPDF = document.getElementById("searchPDF");

const pdfReader = document.getElementById("pdfReader");
const readerTitle = document.getElementById("readerTitle");
const readerPages = document.getElementById("readerPages");
const closeReader = document.getElementById("closeReader");


// ============================================
// 3. APPLICATION STATE
// ============================================

let currentUser = null;
let isSigningUp = true;
let documents = [];
let currentPdfUrl = null;


// ============================================
// 4. HELPERS
// ============================================

function showMessage(element, message, isError = false) {
    if (!element) return;

    element.textContent = message;
    element.style.color = isError ? "#fb7185" : "#4ade80";
}

function safeText(value) {
    return String(value ?? "");
}

function formatFileSize(bytes) {
    if (!bytes) return "PDF document";

    if (bytes < 1024 * 1024) {
        return (bytes / 1024).toFixed(0) + " KB";
    }

    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function escapeHTML(value) {
    return safeText(value).replace(/[&<>"']/g, function (char) {
        const replacements = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return replacements[char];
    });
}

function getElement(id) {
    return document.getElementById(id);
}


// ============================================
// 5. SIGN UP / SIGN IN
// ============================================

if (authToggle) {
    authToggle.addEventListener("click", function () {
        isSigningUp = !isSigningUp;

        authTitle.textContent = isSigningUp
            ? "Join GRADE X"
            : "Welcome Back";

        authMessage.textContent = isSigningUp
            ? "Create your student account to get started."
            : "Sign in to continue learning.";

        authSubmit.textContent = isSigningUp
            ? "Create Account"
            : "Sign In";

        authToggle.textContent = isSigningUp
            ? "Already have an account? Sign in"
            : "New student? Create an account";

        if (authStatus) authStatus.textContent = "";
    });
}

if (authForm) {
    authForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const email = emailInput.value.trim();
        const password = passwordInput.value;

        authSubmit.disabled = true;

        showMessage(
            authStatus,
            isSigningUp ? "Creating your account..." : "Signing you in..."
        );

        try {
            if (isSigningUp) {
                const { data, error } = await db.auth.signUp({
                    email: email,
                    password: password,
                    options: {
                        emailRedirectTo:
                            "https://kevinmorgan2949-dev.github.io/Grade-x-app/"
                    }
                });

                if (error) throw error;

                if (data.session) {
                    showMessage(
                        authStatus,
                        "Account created successfully!"
                    );
                } else {
                    showMessage(
                        authStatus,
                        "Account created! Check your email for the verification link. Sign in after verification."
                    );
                }
            } else {
                const { error } = await db.auth.signInWithPassword({
                    email: email,
                    password: password
                });

                if (error) throw error;

                showMessage(authStatus, "Login successful!");
            }
        } catch (error) {
            showMessage(
                authStatus,
                error.message || "Authentication failed. Please try again.",
                true
            );
        } finally {
            authSubmit.disabled = false;
        }
    });
}


// ============================================
// 6. AUTHENTICATION STATE
// ============================================

async function updateAppSession(session) {
    currentUser = session?.user || null;

    if (!currentUser) {
        authSection.hidden = false;
        appSection.hidden = true;

        documents = [];

        if (pdfList) pdfList.innerHTML = "";

        if (pdfReader) pdfReader.hidden = true;

        currentPdfUrl = null;
        return;
    }

    authSection.hidden = true;
    appSection.hidden = false;

    if (studentEmail) {
        studentEmail.textContent = currentUser.email || "Student";
    }

    renderProfile();

    await loadDocuments();
    if (typeof window.restoreGXArenaSession === "function") {
        try { await window.restoreGXArenaSession(); }
        catch (error) { console.warn("Arena resume skipped:", error); }
    }
}

db.auth.onAuthStateChange(function (event, session) {
    setTimeout(function () {
        updateAppSession(session).catch(function (error) {
            console.error("GRADE X session update error:", error);
        });
    }, 0);
});

async function restoreSession() {
    const { data, error } = await db.auth.getSession();

    if (error) {
        console.error("Session error:", error.message);
        showMessage(authStatus, error.message, true);
        return;
    }

    await updateAppSession(data.session);
}

if (signOutBtn) {
    signOutBtn.addEventListener("click", async function () {
        signOutBtn.disabled = true;

        try {
            const { error } = await db.auth.signOut();

            if (error) throw error;
        } catch (error) {
            alert("Could not sign out: " + error.message);
        } finally {
            signOutBtn.disabled = false;
        }
    });
}


// ============================================
// 7. NAVIGATION
// ============================================

const navButtons = document.querySelectorAll(".nav-btn");

const pages = {
    library: getElement("libraryPage"),
    bot: getElement("botPage"),
    arena: getElement("arenaPage"),
    wallet: getElement("walletPage"),
    comingSoon: getElement("comingSoonPage"),
    profile: getElement("profilePage")
};

navButtons.forEach(function (button) {
    button.addEventListener("click", function () {
        const pageName = button.dataset.page;

        navButtons.forEach(function (item) {
            item.classList.remove("active");
        });

        button.classList.add("active");

        Object.keys(pages).forEach(function (key) {
            if (pages[key]) {
                pages[key].hidden = key !== pageName;
            }
        });
    });
});


// ============================================
// 8. UPLOAD PDF TO SUPABASE STORAGE
// ============================================

if (uploadForm) {
    uploadForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        if (!currentUser) {
            showMessage(uploadStatus, "Please sign in first.", true);
            return;
        }

        const title = getElement("pdfTitle").value.trim();
        const subject = getElement("pdfSubject").value;
        const description =
            getElement("pdfDescription").value.trim();

        const fileInput = getElement("pdfFile");
        const file = fileInput.files[0];

        if (!file) {
            showMessage(uploadStatus, "Choose a PDF file first.", true);
            return;
        }

        const isPdf =
            file.type === "application/pdf" ||
            file.name.toLowerCase().endsWith(".pdf");

        if (!isPdf) {
            showMessage(uploadStatus, "Only PDF files are allowed.", true);
            return;
        }

        const MAX_FILE_SIZE = 20 * 1024 * 1024;

        if (file.size > MAX_FILE_SIZE) {
            showMessage(
                uploadStatus,
                "This file is over 20 MB. Please choose a smaller PDF.",
                true
            );
            return;
        }

        uploadBtn.disabled = true;

        let storagePath = null;
        let uploaded = false;

        showMessage(uploadStatus, "Uploading PDF to the cloud...");

        try {
            const safeFileName = file.name
                .replace(/[^a-zA-Z0-9._-]/g, "_")
                .slice(-100);

            storagePath =
                currentUser.id +
                "/" +
                crypto.randomUUID() +
                "_" +
                safeFileName;

            const { error: uploadError } = await db.storage
                .from(BUCKET_NAME)
                .upload(storagePath, file, {
                    contentType: "application/pdf",
                    upsert: false
                });

            if (uploadError) throw uploadError;

            uploaded = true;

            showMessage(
                uploadStatus,
                "File uploaded! Saving document details..."
            );

            const { error: recordError } = await db
                .from("pdf_documents")
                .insert({
                    title: title,
                    subject: subject,
                    description: description,
                    storage_path: storagePath,
                    original_filename: file.name,
                    file_size: file.size,
                    uploader_id: currentUser.id,
                    is_published: true
                });

            if (recordError) throw recordError;

            uploadForm.reset();

            showMessage(
                uploadStatus,
                "Success! Your PDF is now in the GRADE X Library."
            );

            await loadDocuments();
        } catch (error) {
            console.error("PDF upload error:", error);

            if (uploaded && storagePath) {
                const { error: cleanupError } = await db.storage
                    .from(BUCKET_NAME)
                    .remove([storagePath]);

                if (cleanupError) {
                    console.error("Cleanup error:", cleanupError.message);
                }
            }

            showMessage(
                uploadStatus,
                "Upload failed: " + error.message,
                true
            );
        } finally {
            uploadBtn.disabled = false;
        }
    });
}


// ============================================
// 9. LOAD PDF LIBRARY
// ============================================

async function loadDocuments() {
    if (!currentUser || !pdfList) return;

    pdfList.innerHTML =
        '<div class="empty-state"><span>⏳</span><h3>Loading library...</h3></div>';

    try {
        const { data, error } = await db
            .from("published_pdfs_with_authors")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) throw error;

        documents = (data || []).map(function (doc) {
            return {
                ...doc,
                author_name: doc.author_name || "GRADE X Student",
                author_avatar: doc.author_avatar || ""
            };
        });

        renderDocuments();
    } catch (error) {
        console.error("Library error:", error);

        pdfList.innerHTML = `
            <div class="empty-state">
                <span>⚠️</span>
                <h3>Library could not load</h3>
                <p>${escapeHTML(error.message)}</p>
            </div>
        `;
    }
}


// ============================================
// 10. DISPLAY DOCUMENTS
// ============================================

function renderDocuments() {
    if (botPDF) {
        const previousSelection = botPDF.value;

        botPDF.innerHTML =
            '<option value="">General questions (no PDF selected)</option>';

        documents.forEach(function (doc) {
            const option = document.createElement("option");
            option.value = doc.id;
            option.textContent =
                doc.title + " — " + (doc.subject || "General");

            botPDF.appendChild(option);
        });

        if (documents.some(function (doc) {
            return String(doc.id) === previousSelection;
        })) {
            botPDF.value = previousSelection;
        }
    }

    if (!pdfList) return;

    const searchTerm = searchPDF
        ? searchPDF.value.trim().toLowerCase()
        : "";

    const filteredDocuments = documents.filter(function (doc) {
        return (
            safeText(doc.title).toLowerCase().includes(searchTerm) ||
            safeText(doc.subject).toLowerCase().includes(searchTerm) ||
            safeText(doc.description).toLowerCase().includes(searchTerm)
        );
    });

    if (!filteredDocuments.length) {
        pdfList.innerHTML = `
            <div class="empty-state">
                <span>📚</span>
                <h3>No documents found</h3>
                <p>Try another search or upload a learning resource.</p>
            </div>
        `;
        return;
    }

    pdfList.innerHTML = filteredDocuments.map(function (doc) {
        return `
            <article class="pdf-card">
                <div class="pdf-icon">📕</div>

                <h3>${escapeHTML(doc.title)}</h3>

                <p>📘 ${escapeHTML(doc.subject || "General")}</p>

                <p>${escapeHTML(doc.description || "Study material")}</p>

                <div class="pdf-author">
                    ${
                        doc.author_avatar
                            ? `<img
                                src="${escapeHTML(doc.author_avatar)}"
                                alt=""
                                class="pdf-author-avatar"
                                style="width:32px;height:32px;min-width:32px;max-width:32px;min-height:32px;max-height:32px;object-fit:cover;border-radius:50%;flex-shrink:0;">`
                            : `<span
                                class="pdf-author-avatar-fallback"
                                style="width:32px;height:32px;min-width:32px;max-width:32px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;font-size:16px;">👤</span>`
                    }

                    <button
                        type="button"
                        class="pdf-author-name"
                        data-action="view-author"
                        data-author-id="${escapeHTML(doc.uploader_id)}">
                        ${escapeHTML(doc.author_name || "GRADE X Student")}
                    </button>
                </div>

                <p>${formatFileSize(doc.file_size)}</p>

                <div class="pdf-actions">
                    <button
                        type="button"
                        class="secondary-btn"
                        data-action="read"
                        data-id="${escapeHTML(doc.id)}">
                        Read
                    </button>

                    <button
                        type="button"
                        class="secondary-btn"
                        data-action="download"
                        data-id="${escapeHTML(doc.id)}">
                        Download
                    </button>
                </div>
            </article>
        `;
    }).join("");
}

if (searchPDF) {
    searchPDF.addEventListener("input", renderDocuments);
}


// ============================================
// 11. GET A PUBLIC PDF URL
// ============================================

function getPublicPdfUrl(storagePath) {
    const { data } = db.storage
        .from(BUCKET_NAME)
        .getPublicUrl(storagePath);

    return data.publicUrl;
}


// ============================================
// 12. READ PDF AND PUBLIC STUDENT PROFILES
// ============================================

if (pdfList) {
    pdfList.addEventListener("click", async function (event) {
        const button = event.target.closest("button[data-action]");

        if (!button) return;

        const action = button.dataset.action;

        if (action === "view-author") {
            const authorId = button.dataset.authorId;

            if (!authorId) {
                alert("Student profile is unavailable.");
                return;
            }

            await openPublicStudentProfile(authorId);
            return;
        }

        const documentId = button.dataset.id;

        const doc = documents.find(function (item) {
            return String(item.id) === String(documentId);
        });

        if (!doc) return;

        const url = getPublicPdfUrl(doc.storage_path);

        if (action === "download") {
            const link = document.createElement("a");

            link.href = url;
            link.download = doc.original_filename || "document.pdf";
            link.target = "_blank";
            link.rel = "noopener noreferrer";

            document.body.appendChild(link);
            link.click();
            link.remove();
            return;
        }

        if (action === "read") {
            await openPdfReader(doc, url);
        }
    });
}

async function openPublicStudentProfile(studentId) {
    const profilePage = getElement("publicStudentProfilePage");
    const nameElement = getElement("publicStudentName");
    const avatarImage = getElement("publicStudentAvatar");
    const avatarFallback = getElement("publicStudentAvatarFallback");
    const joinedElement = getElement("publicStudentJoined");
    const pdfContainer = getElement("publicStudentPDFs");
    const statusElement = getElement("publicStudentProfileStatus");

    if (!profilePage) {
        alert("Student profile screen could not be found.");
        return;
    }

    if (nameElement) nameElement.textContent = "Loading profile...";
    if (joinedElement) joinedElement.textContent = "";
    if (pdfContainer) pdfContainer.innerHTML = "<p>Loading study materials...</p>";
    if (statusElement) statusElement.textContent = "";

    if (avatarImage) {
        avatarImage.hidden = true;
        avatarImage.removeAttribute("src");
    }

    if (avatarFallback) avatarFallback.hidden = false;

    Object.keys(pages).forEach(function (key) {
        if (pages[key]) pages[key].hidden = true;
    });

    profilePage.hidden = false;
    profilePage.scrollIntoView({ behavior: "smooth", block: "start" });

    try {
        const { data: student, error: profileError } = await db
            .from("student_public_profiles")
            .select("id, full_name, display_name, avatar_url, created_at")
            .eq("id", studentId)
            .maybeSingle();

        if (profileError) throw profileError;

        if (!student) {
            if (nameElement) nameElement.textContent = "GRADE X Student";
            if (pdfContainer) {
                pdfContainer.innerHTML = "<p>Student profile not found.</p>";
            }
            return;
        }

        if (nameElement) {
            nameElement.textContent =
                student.display_name ||
                student.full_name ||
                "GRADE X Student";
        }

        if (student.avatar_url && avatarImage) {
            avatarImage.src = student.avatar_url;
            avatarImage.hidden = false;

            if (avatarFallback) avatarFallback.hidden = true;
        }

                if (student.created_at && joinedElement) {
            joinedElement.textContent =
                "Joined " +
                new Date(student.created_at).toLocaleDateString();
        }
        await loadProfileFollowStats(studentId, "publicStudentFollowerCount", "publicStudentFollowingCount");
        await setupPublicStudentFollow(studentId);


        const { data: studentPDFs, error: pdfError } = await db
            .from("published_pdfs_with_authors")
            .select("id, title, subject, description, file_size, uploader_id, storage_path, original_filename, created_at")
            .eq("uploader_id", studentId)
            .order("created_at", { ascending: false });

        if (pdfError) throw pdfError;

        if (!studentPDFs || studentPDFs.length === 0) {
            if (pdfContainer) {
                pdfContainer.innerHTML =
                    "<p>This student hasn't published any PDFs yet.</p>";
            }
            return;
        }

        if (pdfContainer) {
            pdfContainer.innerHTML = studentPDFs.map(function (doc) {
                return `
                    <article class="pdf-card">
                        <div class="pdf-icon">📕</div>
                        <h3>${escapeHTML(doc.title || "Untitled PDF")}</h3>
                        <p>📘 ${escapeHTML(doc.subject || "General")}</p>
                        <p>${escapeHTML(doc.description || "Study material")}</p>
                        <p>${formatFileSize(doc.file_size || 0)}</p>

                        <div class="pdf-actions">
                            <button type="button"
                                class="secondary-btn"
                                data-action="public-read"
                                data-id="${escapeHTML(doc.id)}">
                                Read
                            </button>

                            <button type="button"
                                class="secondary-btn"
                                data-action="public-download"
                                data-id="${escapeHTML(doc.id)}">
                                Download
                            </button>
                        </div>
                    </article>
                `;
            }).join("");
        }
    } catch (error) {
        console.error("Public student profile error:", error);

        if (pdfContainer) {
            pdfContainer.innerHTML =
                "<p>Couldn't load this student's study materials. Please try again.</p>";
        }

        if (statusElement) {
            statusElement.textContent =
                error.message || "An error occurred.";
        }
    }
}

const closePublicStudentProfileBtn =
    getElement("closePublicStudentProfileBtn");

if (closePublicStudentProfileBtn) {
    closePublicStudentProfileBtn.addEventListener("click", function () {
        const profilePage = getElement("publicStudentProfilePage");

        if (profilePage) profilePage.hidden = true;

        Object.keys(pages).forEach(function (key) {
            if (pages[key]) pages[key].hidden = key !== "library";
        });

        if (pages.library) {
            pages.library.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        }
    });
}

const publicStudentPDFs = getElement("publicStudentPDFs");

if (publicStudentPDFs) {
    publicStudentPDFs.addEventListener("click", async function (event) {
        const button = event.target.closest("button[data-action]");

        if (!button) return;

        const action = button.dataset.action;
        const documentId = button.dataset.id;

        let doc = documents.find(function (item) {
            return String(item.id) === String(documentId);
        });

        if (!doc) {
            const { data, error } = await db
                .from("published_pdfs_with_authors")
                .select("id, title, subject, description, file_size, uploader_id, storage_path, original_filename")
                .eq("id", documentId)
                .maybeSingle();

            if (error || !data) {
                alert("This PDF could not be found.");
                return;
            }

            doc = data;
        }

        const url = getPublicPdfUrl(doc.storage_path);

        if (action === "public-read") {
            await openPdfReader(doc, url);
            return;
        }

        if (action === "public-download") {
            const link = document.createElement("a");

            link.href = url;
            link.download = doc.original_filename || "document.pdf";
            link.target = "_blank";
            link.rel = "noopener noreferrer";

            document.body.appendChild(link);
            link.click();
            link.remove();
        }
    });
}


// ============================================
// PDF READER
// ============================================

async function openPdfReader(doc, url) {
    if (!window.pdfjsLib) {
        alert("The PDF reader could not load. Check your internet connection.");
        return;
    }

    currentPdfUrl = url;

    pdfReader.hidden = false;
    readerTitle.textContent = doc.title || "PDF document";

    readerPages.innerHTML = "<p>Loading PDF pages...</p>";

    pdfReader.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

    try {
        const loadingTask = pdfjsLib.getDocument({ url });
        const pdf = await loadingTask.promise;

        if (currentPdfUrl !== url) return;

        readerPages.innerHTML = "";

        const pagesToRender = Math.min(pdf.numPages, 10);

        for (
            let pageNumber = 1;
            pageNumber <= pagesToRender;
            pageNumber++
        ) {
            if (currentPdfUrl !== url) return;

            const page = await pdf.getPage(pageNumber);
            const viewport = page.getViewport({ scale: 1.2 });

            const canvas = document.createElement("canvas");
            const context = canvas.getContext("2d");

            canvas.width = viewport.width;
            canvas.height = viewport.height;

            canvas.setAttribute(
                "aria-label",
                "PDF page " + pageNumber
            );

            readerPages.appendChild(canvas);

            await page.render({
                canvasContext: context,
                viewport: viewport
            }).promise;
        }

        if (pdf.numPages > pagesToRender) {
            const note = document.createElement("p");

            note.textContent =
                "Showing the first 10 pages. Download the PDF to read the remaining " +
                (pdf.numPages - pagesToRender) +
                " pages.";

            readerPages.appendChild(note);
        }
    } catch (error) {
        console.error("PDF reader error:", error);

        readerPages.innerHTML = `
            <p>Unable to display this PDF inside the app.</p>
            <p>${escapeHTML(error.message)}</p>
            <a href="${escapeHTML(url)}"
               target="_blank"
               rel="noopener noreferrer">
               Open PDF in browser
            </a>
        `;
    }
}

if (closeReader) {
    closeReader.addEventListener("click", function () {
        currentPdfUrl = null;
        pdfReader.hidden = true;
        readerPages.innerHTML = "";
    });
}


// ============================================
// 13. GRADE BOT
// ============================================

const chatForm = getElement("chatForm");
const chatInput = getElement("chatInput");
const chatMessages = getElement("chatMessages");
const botPDF = getElement("botPDF");
const botPDFStatus = getElement("botPDFStatus");

async function extractPdfText(doc) {
    if (!window.pdfjsLib) {
        throw new Error(
            "PDF reader is unavailable. Please refresh the app."
        );
    }

    const url = getPublicPdfUrl(doc.storage_path);
    const loadingTask = pdfjsLib.getDocument({ url });
    const pdf = await loadingTask.promise;

    let extractedText = "";
    const maxPages = Math.min(pdf.numPages, 30);

    for (let pageNumber = 1; pageNumber <= maxPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();

        const pageText = content.items
            .map(function (item) {
                return item.str || "";
            })
            .join(" ");

        extractedText +=
            "\n[Page " + pageNumber + "]\n" + pageText;

        if (extractedText.length >= 24000) {
            extractedText = extractedText.slice(0, 24000);
            break;
        }
    }

    if (!extractedText.trim()) {
        throw new Error(
            "No selectable text was found in this PDF. It may be a scanned document."
        );
    }

    return extractedText;
}

if (chatForm && chatInput && chatMessages) {
    chatForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const question = chatInput.value.trim();

        if (!question) return;

        const selectedPdfId = botPDF ? botPDF.value : "";

        const selectedPdf = documents.find(function (doc) {
            return String(doc.id) === String(selectedPdfId);
        });

        const userMessage = document.createElement("div");
        userMessage.className = "user-message";
        userMessage.textContent = question;
        chatMessages.appendChild(userMessage);

        const botMessage = document.createElement("div");
        botMessage.className = "bot-message";
        botMessage.textContent = "GRADE BOT is thinking... 🤖";
        chatMessages.appendChild(botMessage);

        chatInput.value = "";
        chatInput.disabled = true;

        if (botPDF) botPDF.disabled = true;

        chatMessages.scrollTop = chatMessages.scrollHeight;

        let pdfContext = "";

        try {
            if (selectedPdf) {
                showMessage(
                    botPDFStatus,
                    "Extracting text from your PDF..."
                );

                pdfContext = await extractPdfText(selectedPdf);

                // SPEED BOOST: Trim context to roughly 8,000 characters max
                if (pdfContext.length > 8000) {
                    pdfContext = pdfContext.slice(0, 8000) + "\n[Content truncated for speed]";
                }

                showMessage(
                    botPDFStatus,
                    "Studying: " + selectedPdf.title
                );
            } else {
                if (botPDFStatus) {
                    botPDFStatus.textContent =
                        "General questions (no PDF selected)";
                }
            }

                        const response = await fetch("https://vkojdzbhautxwcujmjiu.supabase.co/functions/v1/dynamic-function", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${SUPABASE_ANON_KEY}`
                },
                body: JSON.stringify({
                    question: question,
                    pdfContext: pdfContext,
                    pdfTitle: selectedPdf ? selectedPdf.title : ""
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data?.error || "Couldn't connect to GRADE BOT. Please try again.");
            }


            if (!data || !data.answer) {
                throw new Error(
                    data?.error || "GRADE BOT returned no answer."
                );
            }

            botMessage.textContent = data.answer;
        } catch (error) {
            console.error("GRADE BOT error:", error);

            botMessage.textContent =
                error.message ||
                "GRADE BOT couldn't respond. Please try again.";

            if (selectedPdf && botPDFStatus) {
                showMessage(
                    botPDFStatus,
                    "PDF question failed: " + error.message,
                    true
                );
            }
        } finally {
            chatInput.disabled = false;

            if (botPDF) botPDF.disabled = false;

            chatInput.focus();
            chatMessages.scrollTop = chatMessages.scrollHeight;
        }
    });
}

// ============================================
// 14. GRADE X ARENA — SOLO + MULTIPLAYER
// ============================================
(function initGXArena() {
    const $ = getElement;
    const ids = ["gxmHome", "gxmSoloSetup", "gxmMultiSetup", "gxmLobby", "gxmMultiGame", "quizArea"];
    const panels = Object.fromEntries(ids.map(id => [id, $(id)]));
    const subjectSelect = $("gxmSubjectSelect");
    const subjectStatus = $("gxmSubjectStatus");
    const soloStart = $("startQuiz");
    const quizQuestion = $("quizQuestion");
    const quizOptions = $("quizOptions");
    const quizFeedback = $("quizFeedback");
    const nextQuestion = $("nextQuestion");
    const prizeLadder = $("gxmPrizeLadder");
    const levels = ["LEVEL 01","LEVEL 02","LEVEL 03","LEVEL 04","SAFE 05","LEVEL 06","LEVEL 07","LEVEL 08","LEVEL 09","SAFE 10","LEVEL 11","LEVEL 12","LEVEL 13","LEVEL 14","GRAND 15"];
    let subjects = [], subjectsLoaded = false, subjectLoadPromise = null;
    let solo = { number: 0, subjectId: null, question: null, selected: null, busy: false, finished: false };
    let room = null, roomPlayer = null, roomChannel = null, matchChannel = null, activeRoomQuestion = null, matchTimer = null, matchPollTimer = null, matchDeadline = null, hasAnswered = false;
    let multiSubjectsLoaded = false, processingRound = false, processingRoundId = null, lastProgressionAttempt = 0, loadingRound = false, restoringArenaRoom = false;
    const ARENA_ROOM_KEY = "gx:activeArenaRoom";
    const ARENA_PANEL_KEY = "gx:arenaPanel";

    function showPanel(id) {
        ids.forEach(key => { if (panels[key]) panels[key].hidden = key !== id; });
        try { localStorage.setItem(ARENA_PANEL_KEY, id); } catch (_) {}
    }
    function status(el, msg, error=false) { if (!el) return; el.textContent = msg || ""; el.style.color = error ? "#ff9aa5" : ""; }
    function callError(error) { return error?.message || error?.details || "Something went wrong. Please try again."; }
    function escape(value) { return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

    async function loadSubjects(force=false) {
        if (subjectsLoaded && !force) return subjects;
        if (subjectLoadPromise) return subjectLoadPromise;
        subjectLoadPromise = (async () => {
            if (subjectSelect) { subjectSelect.disabled = true; subjectSelect.innerHTML = '<option value="">Loading subjects...</option>'; }
            try {
                const {data,error} = await db.from("gx_arena_subjects").select("*");
                if (error) throw error;
                subjects = (Array.isArray(data) ? data : []).filter(x => x && x.id && x.is_active !== false && x.active !== false)
                    .map(x => ({id:String(x.id), name:String(x.subject_name || x.name || x.title || "").trim()})).filter(x => x.name).sort((a,b)=>a.name.localeCompare(b.name));
                if (!subjects.length) throw new Error("No active Arena subjects were found.");
                if (subjectSelect) {
                    subjectSelect.innerHTML = '<option value="">Choose a subject</option>';
                    subjects.forEach(x => { const o=document.createElement("option"); o.value=x.id; o.textContent=x.name; subjectSelect.appendChild(o); });
                    subjectSelect.disabled = false;
                }
                status(subjectStatus, subjects.length + " subjects available.");
                subjectsLoaded = true;
                renderMultiSubjects();
                return subjects;
            } catch(e) { status(subjectStatus, callError(e), true); throw e; }
            finally { if(subjectSelect) subjectSelect.disabled = false; subjectLoadPromise = null; }
        })();
        return subjectLoadPromise;
    }

    function renderMultiSubjects() {
        const box=$("gxmMultiSubjects"); if(!box || !subjects.length) return;
        box.innerHTML="";
        subjects.forEach(s=>{ const label=document.createElement("label"); const input=document.createElement("input"); input.type="checkbox"; input.value=s.id; input.checked=true; label.append(input,document.createTextNode(s.name)); box.appendChild(label); });
        multiSubjectsLoaded=true;
    }

    function renderLadder() {
        if(!prizeLadder) return;
        prizeLadder.innerHTML="";
        levels.forEach((label,i)=>{ const li=document.createElement("li"); if([4,9,14].includes(i))li.classList.add("safe"); if(i<solo.number)li.classList.add("passed"); if(i===solo.number && !solo.finished)li.classList.add("current"); const n=document.createElement("span");n.textContent=String(i+1).padStart(2,"0");const t=document.createElement("span");t.textContent=label;li.append(n,t);prizeLadder.appendChild(li); });
        const prize=$("gxmPrizeNow"); if(prize) prize.textContent=solo.finished?"COMPLETED":"LEVEL "+String(Math.min(solo.number+1,15)).padStart(2,"0");
    }

    function showSoloQuestion(q) {
        const text=q?.question_text || q?.question || q?.text;
        if(!text || !Array.isArray(q.options) || q.options.length!==4 || !q.id) throw new Error("GRADE BOT returned an incomplete question.");

        // Every newly loaded question must restore the answer-submit handler.
        // Without this, Question 2 keeps the previous NEXT QUESTION handler
        // and tapping LOCK ANSWER generates another question instead.
        nextQuestion.onclick=submitSoloAnswer;
        nextQuestion.textContent="LOCK ANSWER";
        nextQuestion.hidden=true;
        nextQuestion.disabled=true;

        solo.question=q;
        solo.selected=null;
        quizQuestion.textContent=text;
        $("quizProgress").textContent="QUESTION "+String(solo.number+1).padStart(2,"0")+" / 15";
        status(quizFeedback,"Choose an answer, then lock it in.");
        quizOptions.innerHTML="";

        q.options.forEach((value,i)=>{
            const b=document.createElement("button");
            b.type="button";
            b.className="gxm-option";
            const letter=document.createElement("span");
            letter.className="gxm-letter";
            letter.textContent="ABCD"[i];
            const label=document.createElement("span");
            label.textContent=String(value);
            b.append(letter,label);
            b.addEventListener("click",()=>{
                if(solo.busy || solo.selected!==null)return;
                solo.selected=i;
                quizOptions.querySelectorAll("button").forEach(x=>x.classList.remove("selected"));
                b.classList.add("selected");
                status(quizFeedback,"Option "+"ABCD"[i]+" selected.");
                nextQuestion.hidden=false;
                nextQuestion.disabled=false;
            });
            quizOptions.appendChild(b);
        });

        renderLadder();
    }

    async function generateSoloQuestion() {
        if(solo.busy || solo.finished)return;

        solo.busy=true;
        soloStart.disabled=true;
        nextQuestion.disabled=true;
        nextQuestion.hidden=true;
        quizOptions.innerHTML='<div class="gxm-loading"><span class="gxm-spinner"></span><span>GRADE BOT is preparing your question...</span></div>';
        status(quizFeedback,"");

        try {
            if(!currentUser)throw new Error("Please sign in before starting practice.");

            const {data,error}=await db.functions.invoke("gx-arena",{
                body:{
                    action:"generate_question",
                    subject_id:solo.subjectId,
                    difficulty:solo.number<5?"easy":solo.number<10?"normal":"hard",
                    education_level:"ND",
                    exam_source:"general"
                }
            });

            if(error)throw error;
            if(!data || data.success===false)throw new Error(data?.error || "Question generation failed.");

            showSoloQuestion(data.question || data);
        } catch(e) {
            quizOptions.innerHTML="";
            quizQuestion.textContent="We couldn't load this question.";
            status(quizFeedback,callError(e),true);

            const retry=document.createElement("button");
            retry.type="button";
            retry.className="gxm-confirm";
            retry.textContent="TRY AGAIN";
            retry.onclick=generateSoloQuestion;
            quizOptions.appendChild(retry);
        } finally {
            solo.busy=false;
            soloStart.disabled=false;

            // Do not expose LOCK ANSWER/NEXT QUESTION during generation.
            if(solo.question && solo.selected===null) {
                nextQuestion.hidden=true;
                nextQuestion.disabled=false;
            }
        }
    }

    async function submitSoloAnswer() {
        if(solo.selected===null || solo.busy || !solo.question || solo.finished)return;

        solo.busy=true;
        nextQuestion.disabled=true;
        nextQuestion.hidden=true;
        quizOptions.querySelectorAll("button").forEach(b=>b.disabled=true);
        status(quizFeedback,"Checking your answer securely...");

        try {
            const {data,error}=await db.functions.invoke("gx-arena",{
                body:{
                    action:"submit_solo_answer",
                    question_id:solo.question.id,
                    selected_option:"ABCD"[solo.selected]
                }
            });

            if(error)throw error;
            if(!data || data.success===false)throw new Error(data?.error || "Your answer could not be checked.");

            const correct=!!data.correct;
            const correctIndex=Number(data.answer_index);

            quizOptions.querySelectorAll(".gxm-option").forEach((b,i)=>{
                if(i===correctIndex)b.classList.add("correct");
                if(i===solo.selected && !correct)b.classList.add("wrong");
            });

            status(quizFeedback,(correct?"Correct!":"Not quite.")+" "+(data.explanation || ""));
            solo.number++;
            renderLadder();

            if(solo.number>=15) {
                solo.finished=true;
                nextQuestion.textContent="FINISH";
                nextQuestion.onclick=()=>{resetSolo();showPanel("gxmHome");};
            } else {
                nextQuestion.textContent="NEXT QUESTION";
                nextQuestion.onclick=generateSoloQuestion;
            }

            nextQuestion.hidden=false;
        } catch(e) {
            quizOptions.querySelectorAll("button").forEach(b=>b.disabled=false);
            status(quizFeedback,callError(e),true);
            nextQuestion.textContent="RETRY ANSWER";
            nextQuestion.onclick=submitSoloAnswer;
            nextQuestion.hidden=false;
        } finally {
            solo.busy=false;
            nextQuestion.disabled=false;
        }
    }
    function resetSolo(){solo={number:0,subjectId:null,question:null,selected:null,busy:false,finished:false};quizOptions.innerHTML="";quizQuestion.textContent="Your question will appear here.";status(quizFeedback,"");nextQuestion.onclick=submitSoloAnswer;renderLadder();}

    function selectedSubjectIds(){return Array.from($("gxmMultiSubjects")?.querySelectorAll('input[type="checkbox"]:checked')||[]).map(x=>x.value);}
    async function createRoom(){
        status($("gxmMultiStatus"),"");
        try{if(!currentUser)throw new Error("Sign in before creating a room.");const subject_ids=selectedSubjectIds();if(!subject_ids.length)throw new Error("Select at least one subject.");
            const {data,error}=await db.rpc("gx_arena_create_room",{p_difficulty:$("gxmDifficulty").value,p_match_type:"practice",p_question_time_seconds:Number($("gxmQuestionTime").value),p_max_players:Number($("gxmMaxPlayers").value),p_subject_ids:subject_ids});
            if(error)throw error;if(!data?.success)throw new Error(data?.message||"Room creation failed.");await enterRoom(data.room_id,data.room_code);
        }catch(e){status($("gxmMultiStatus"),callError(e),true);}
    }
    async function joinRoom(){status($("gxmMultiStatus"),"");try{if(!currentUser)throw new Error("Sign in before joining a room.");const code=$("gxmRoomCode").value.trim().toUpperCase();if(!/^[A-Z0-9]{6}$/.test(code))throw new Error("Enter a valid six-character room code.");const {data,error}=await db.rpc("gx_arena_join_room",{p_room_code:code});if(error)throw error;if(!data?.success)throw new Error(data?.message||"Could not join room.");await enterRoom(data.room_id,data.room_code||code);}catch(e){status($("gxmMultiStatus"),callError(e),true);}}

    async function refreshLobby(){if(!room)return;const {data:players,error}=await db.from("gx_arena_room_players").select("id,user_id,participant_type,status,is_ready,score").eq("room_id",room.id).order("joined_at");if(error){status($("gxmLobbyStatus"),callError(error),true);return;}const humans=(players||[]).filter(p=>p.participant_type==="human" && p.status!=="left");const host=room.host_id===currentUser?.id;const mine=humans.find(p=>p.user_id===currentUser?.id);roomPlayer=mine||roomPlayer;
        $("gxmPlayerList").innerHTML=humans.map((p,i)=>'<div class="gxm-player-row"><span>'+escape(p.user_id===currentUser?.id?"You":"Player "+(i+1))+(p.user_id===room.host_id?' · HOST':'')+'</span><small>'+(p.is_ready?'READY':'NOT READY')+'</small></div>').join("")||'<p class="gxm-note">No players have joined yet.</p>';
        status($("gxmLobbyStatus"),humans.length+" player(s) in room · "+humans.filter(p=>p.is_ready).length+" ready");$("gxmReady").textContent=mine?.is_ready?"CANCEL READY":"I'M READY";$("gxmStartMatch").hidden=!host;
    }
    async function enterRoom(roomId,code){
        try { localStorage.setItem(ARENA_ROOM_KEY, roomId); } catch (_) {}
        if(roomChannel){await db.removeChannel(roomChannel);roomChannel=null;}room={id:roomId,code,host_id:null};
        const {data:r,error}=await db.from("gx_arena_rooms").select("id,room_code,host_id,status,question_count,question_time_seconds,current_round").eq("id",roomId).single();if(error)throw error;room={...r};
        $("gxmLobbyCode").textContent=code;showPanel("gxmLobby");await refreshLobby();
        roomChannel=db.channel("gx-arena-room-"+roomId).on("postgres_changes",{event:"*",schema:"public",table:"gx_arena_room_players",filter:"room_id=eq."+roomId},refreshLobby).on("postgres_changes",{event:"UPDATE",schema:"public",table:"gx_arena_rooms",filter:"id=eq."+roomId},payload=>{room={...room,...payload.new};if(room.status==="in_progress")startMultiplayerGame();}).subscribe();
        if(room.status==="in_progress")startMultiplayerGame();
    }
    async function toggleReady(){try{const {data:mine,error:findErr}=await db.from("gx_arena_room_players").select("is_ready").eq("room_id",room.id).eq("user_id",currentUser.id).single();if(findErr)throw findErr;const {data,error}=await db.rpc("gx_arena_set_ready",{p_room_id:room.id,p_is_ready:!mine.is_ready});if(error)throw error;if(!data?.success)throw new Error(data?.message||"Could not update ready status.");await refreshLobby();}catch(e){status($("gxmLobbyStatus"),callError(e),true);}}
    async function startMatch(){try{const {data,error}=await db.functions.invoke("gx-arena",{body:{action:"start_match",room_id:room.id}});if(error)throw error;if(!data?.success)throw new Error(data?.error||"Could not start match.");room.status="in_progress";await startMultiplayerGame();}catch(e){status($("gxmLobbyStatus"),callError(e),true);}}

    async function startMultiplayerGame(){
        if(!room || $("gxmMultiGame").hidden===false) return;
        showPanel("gxmMultiGame");
        if(roomChannel){await db.removeChannel(roomChannel);roomChannel=null;}
        if(matchChannel) await db.removeChannel(matchChannel);
        matchChannel=db.channel("gx-arena-live-"+room.id)
            .on("postgres_changes",{event:"*",schema:"public",table:"gx_arena_room_questions",filter:"room_id=eq."+room.id},syncCurrentRound)
            .on("postgres_changes",{event:"*",schema:"public",table:"gx_arena_answers",filter:"room_id=eq."+room.id},refreshMatchState)
            .on("postgres_changes",{event:"*",schema:"public",table:"gx_arena_room_players",filter:"room_id=eq."+room.id},refreshScoreboard)
            .subscribe();
        await loadCurrentRound();
        await refreshScoreboard();
        if(matchPollTimer) clearInterval(matchPollTimer);
        matchPollTimer=setInterval(syncCurrentRound,2500);
    }

    async function syncCurrentRound(){
        if(!room || loadingRound) return;
        const {data,error}=await db.from("gx_arena_room_questions").select("id,room_id,question_id,round_number,status,opened_at,closes_at").eq("room_id",room.id).order("round_number",{ascending:false}).limit(1).maybeSingle();
        if(error){console.warn("Round sync failed:",error);return;}
        if(!data) return;
        if(!activeRoomQuestion || data.id!==activeRoomQuestion.id){await loadCurrentRound();return;}
        activeRoomQuestion=data;
        if(data.status!=="open") $("gxmMultiOptions").querySelectorAll("button").forEach(b=>b.disabled=true);
        if(Date.now()>=matchDeadline || data.status!=="open") await processRoomProgression("expired");
        else await refreshMatchState();
    }

    async function loadCurrentRound(){
        if(!room || loadingRound) return;
        loadingRound=true;
        try{
            const {data,error}=await db.from("gx_arena_room_questions").select("id,room_id,question_id,round_number,status,opened_at,closes_at").eq("room_id",room.id).order("round_number",{ascending:false}).limit(1).maybeSingle();
            if(error || !data) return;
            if(activeRoomQuestion?.id===data.id){activeRoomQuestion=data;await refreshMatchState();return;}
            activeRoomQuestion=data;hasAnswered=false;processingRound=false;processingRoundId=null;lastProgressionAttempt=0;
            const {data:q,error:qe}=await db.from("gx_arena_questions").select("id,question_text,options").eq("id",data.question_id).single();
            if(qe||!q) return;
            matchDeadline=data.closes_at?new Date(data.closes_at).getTime():Date.now()+Number(room.question_time_seconds||30)*1000;
            const {data:mine}=await db.from("gx_arena_answers").select("id").eq("room_question_id",data.id).eq("user_id",currentUser.id);
            hasAnswered=Boolean(mine?.length)||data.status!=="open"||Date.now()>=matchDeadline;
            $("gxmRound").textContent="ROUND "+String(data.round_number).padStart(2,"0")+" / 15";
            $("gxmMultiQuestion").textContent=q.question_text;
            const box=$("gxmMultiOptions");box.innerHTML="";
            (q.options||[]).forEach((option,i)=>{const b=document.createElement("button");b.type="button";b.className="gxm-option";const l=document.createElement("span");l.className="gxm-letter";l.textContent="ABCD"[i];const t=document.createElement("span");t.textContent=option;b.append(l,t);b.disabled=hasAnswered;b.addEventListener("click",()=>submitMultiplayerAnswer("ABCD"[i],b));box.appendChild(b);});
            status($("gxmMultiFeedback"),mine?.length?"Your answer is already recorded. Waiting for the round to finish.":hasAnswered?"Time is up. This round is closing.":"Choose one answer before the timer ends.");
            runTimer();await refreshMatchState();
            if(hasAnswered && !mine?.length) await processRoomProgression("expired");
        }finally{loadingRound=false;}
    }

    async function processRoomProgression(reason){
        if(!room||!activeRoomQuestion||processingRound) return;
        if(reason==="expired"&&Date.now()<matchDeadline) return;
        const roundId=activeRoomQuestion.id;
        if(processingRoundId===roundId&&Date.now()-lastProgressionAttempt<4000) return;
        processingRound=true;processingRoundId=roundId;lastProgressionAttempt=Date.now();
        $("gxmMultiOptions").querySelectorAll("button").forEach(b=>b.disabled=true);
        status($("gxmMultiFeedback"),reason==="expired"?"Time is up. Closing the round and syncing the next question...":"Everyone has answered. Moving to the next question...");
        try{
            const {data,error}=await db.functions.invoke("gx-arena",{body:{action:"process_room",room_id:room.id}});
            if(error) throw error;
            if(data?.success===false) throw new Error(data.error||"The round could not be processed.");
            await syncCurrentRound();
        }catch(error){console.warn("Round progression request failed:",error);status($("gxmMultiFeedback"),"Round is closing. Reconnecting to the next question...");}
        finally{processingRound=false;}
    }

    function runTimer(){
        if(matchTimer)clearInterval(matchTimer);
        const tick=()=>{const left=Math.max(0,Math.ceil((matchDeadline-Date.now())/1000));$("gxmTimer").textContent=left+"s";if(left<=0){clearInterval(matchTimer);$("gxmMultiOptions").querySelectorAll("button").forEach(b=>b.disabled=true);if(!hasAnswered)status($("gxmMultiFeedback"),"Time is up. Closing this round...");processRoomProgression("expired");}};
        tick();matchTimer=setInterval(tick,500);
    }

    async function submitMultiplayerAnswer(letter,button){
        if(hasAnswered||!activeRoomQuestion)return;
        if(Date.now()>=matchDeadline||activeRoomQuestion.status!=="open"){
            hasAnswered=true;$("gxmMultiOptions").querySelectorAll("button").forEach(b=>b.disabled=true);status($("gxmMultiFeedback"),"Time is up. Your late answer was not submitted.");await processRoomProgression("expired");return;
        }
        hasAnswered=true;$("gxmMultiOptions").querySelectorAll("button").forEach(b=>b.disabled=true);button.classList.add("selected");status($("gxmMultiFeedback"),"Answer locked. Waiting for the other players...");
        try{const {data,error}=await db.functions.invoke("gx-arena",{body:{action:"submit_answer",room_id:room.id,room_question_id:activeRoomQuestion.id,selected_option:letter}});if(error)throw error;if(data?.success===false)throw new Error(data.error||"Answer could not be submitted.");}
        catch(e){const message=callError(e);if(Date.now()>=matchDeadline||/closed|expired|deadline|time/i.test(message)){status($("gxmMultiFeedback"),"This round has closed. Syncing the next question...");await processRoomProgression("expired");}else{hasAnswered=false;$("gxmMultiOptions").querySelectorAll("button").forEach(b=>b.disabled=false);status($("gxmMultiFeedback"),message,true);}}
    }

    async function refreshMatchState(){
        if(!activeRoomQuestion||!room)return;
        const [{data:answers},{data:players}]=await Promise.all([db.from("gx_arena_answers").select("id,user_id").eq("room_question_id",activeRoomQuestion.id),db.from("gx_arena_room_players").select("id,user_id,status,score,correct_answers").eq("room_id",room.id).eq("participant_type","human")]);
        const count=(answers||[]).length;const active=(players||[]).filter(p=>p.status==="active").length;$("gxmAnswerCount").textContent=count+" / "+active+" ANSWERED";await refreshScoreboard();
        if(active>0&&count>=active) await processRoomProgression("all_answered");
    }
    async function refreshScoreboard(){if(!room)return;const {data,error}=await db.from("gx_arena_room_players").select("user_id,status,score,correct_answers").eq("room_id",room.id).eq("participant_type","human").order("score",{ascending:false});if(error)return;$("gxmScoreboard").innerHTML=(data||[]).map((p,i)=>'<div class="gxm-player-row"><span>#'+(i+1)+' '+escape(p.user_id===currentUser?.id?'You':'Player')+'</span><small>'+Number(p.score||0)+' pts · '+Number(p.correct_answers||0)+' correct</small></div>').join("");}
    async function leaveRoom(){if(roomChannel)await db.removeChannel(roomChannel);if(matchChannel)await db.removeChannel(matchChannel);roomChannel=matchChannel=null;if(matchTimer)clearInterval(matchTimer);if(matchPollTimer)clearInterval(matchPollTimer);matchTimer=matchPollTimer=null;room=null;activeRoomQuestion=null;processingRound=false;processingRoundId=null;try{localStorage.removeItem(ARENA_ROOM_KEY);}catch(_){}showPanel("gxmHome");}

    async function restoreArenaRoom(){
        if(restoringArenaRoom||room||!currentUser)return;
        let savedRoomId="";try{savedRoomId=localStorage.getItem(ARENA_ROOM_KEY)||"";}catch(_){}
        if(!savedRoomId)return;restoringArenaRoom=true;
        try{
            const [{data:r,error:re},{data:membership,error:me}]=await Promise.all([
                db.from("gx_arena_rooms").select("id,room_code,host_id,status,question_count,question_time_seconds,current_round").eq("id",savedRoomId).maybeSingle(),
                db.from("gx_arena_room_players").select("id,status").eq("room_id",savedRoomId).eq("user_id",currentUser.id).eq("participant_type","human").neq("status","left").maybeSingle()
            ]);
            if(re)throw re;if(me)throw me;
            if(!r||!membership||!["waiting","starting","in_progress"].includes(r.status)){try{localStorage.removeItem(ARENA_ROOM_KEY);}catch(_){}return;}
            if(typeof window.switchTab==="function") window.switchTab("arena");
            await enterRoom(r.id,r.room_code);
        }catch(error){console.warn("Could not resume Arena room:",error);}finally{restoringArenaRoom=false;}
    }
    window.restoreGXArenaSession=restoreArenaRoom;
    document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&room&&$("gxmMultiGame").hidden===false)syncCurrentRound().catch(error=>console.warn("Arena foreground sync failed:",error));});

    $("gxmChooseSolo")?.addEventListener("click",async()=>{showPanel("gxmSoloSetup");try{await loadSubjects();}catch(_){}});
    $("gxmChooseMulti")?.addEventListener("click",async()=>{showPanel("gxmMultiSetup");try{await loadSubjects();}catch(e){status($("gxmMultiStatus"),callError(e),true);}});
    $("gxmBackHome")?.addEventListener("click",()=>showPanel("gxmHome"));$("gxmMultiBack")?.addEventListener("click",()=>showPanel("gxmHome"));
    soloStart?.addEventListener("click",async()=>{try{await loadSubjects();solo.subjectId=subjectSelect.value;if(!solo.subjectId)throw new Error("Choose a subject first.");solo.number=0;solo.finished=false;showPanel("quizArea");renderLadder();nextQuestion.onclick=submitSoloAnswer;await generateSoloQuestion();}catch(e){status(subjectStatus,callError(e),true);}});
    $("gxmCreateRoom")?.addEventListener("click",createRoom);$("gxmJoinRoom")?.addEventListener("click",joinRoom);$("gxmReady")?.addEventListener("click",toggleReady);$("gxmStartMatch")?.addEventListener("click",startMatch);$("gxmLeaveRoom")?.addEventListener("click",leaveRoom);
    $("gxmExit")?.addEventListener("click",()=>{if(room)leaveRoom();else{resetSolo();showPanel("gxmHome");}});
    $("gxmRoomCode")?.addEventListener("input",e=>{e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6);});
    resetSolo();
    let savedArenaPanel="gxmHome";try{savedArenaPanel=localStorage.getItem(ARENA_PANEL_KEY)||"gxmHome";}catch(_){}
    if(!ids.includes(savedArenaPanel)||savedArenaPanel==="quizArea")savedArenaPanel="gxmHome";
    showPanel(savedArenaPanel);
})();

// ============================================
// 15. EDIT STUDENT PROFILE
// ============================================

const profileNameInput = getElement("profileNameInput");
const profileUsernameInput = getElement("profileUsernameInput");
const profileBioInput = getElement("profileBioInput");
const profileNameDisplay = getElement("profileName");
const profileEmailDisplay = getElement("profileEmail");
const profilePictureInput = getElement("profilePictureInput");
const profileAvatarImage = getElement("profileAvatarImage");
const profileAvatarFallback = getElement("profileAvatarFallback");
const saveProfileBtn = getElement("saveProfileBtn");
const profileStatus = getElement("profileStatus");

let selectedProfilePicture = null;
let profilePreviewUrl = null;

function renderProfile() {
    if (!currentUser) return;

    const metadata = currentUser.user_metadata || {};
    const displayName = metadata.display_name || "GRADE X Student";
    const avatarUrl = metadata.avatar_url || "";
        if (avatarUrl && profileAvatarImage) {
        profileAvatarImage.src = avatarUrl;
        profileAvatarImage.hidden = false;

        if (profileAvatarFallback) {
            profileAvatarFallback.hidden = true;
        }
    } else {
        if (profileAvatarImage) {
            profileAvatarImage.removeAttribute("src");
            profileAvatarImage.hidden = true;
        }

        if (profileAvatarFallback) {
            profileAvatarFallback.hidden = false;
        }
    }

    if (profileStatus) profileStatus.textContent = "";

    // ADD THIS RIGHT HERE:
    if (currentUser && currentUser.id) {
        loadProfileFollowStats(currentUser.id, "gxProfileFollowerCount", "gxProfileFollowingCount");
    }

    if (profileNameDisplay) {
        profileNameDisplay.textContent = displayName;
    }

    if (profileEmailDisplay) {
        profileEmailDisplay.textContent = currentUser.email || "";
    }

    if (profileNameInput) {
        profileNameInput.value = metadata.display_name || "";
    }

    if (profileUsernameInput) {
        profileUsernameInput.value = "";
        profileUsernameInput.dataset.userId = currentUser.id;

        db.from("student_public_profiles")
            .select("username, bio")
            .eq("id", currentUser.id)
            .maybeSingle()
            .then(function ({ data, error }) {
                if (error) {
                    console.error("Username load error:", error.message);
                    return;
                }

                if (
                    currentUser &&
                    currentUser.id === profileUsernameInput.dataset.userId
                ) {
                    profileUsernameInput.value = data?.username || "";
                    if (profileBioInput) {
                        profileBioInput.value = data?.bio || "";
                    }
                }
            })
            .catch(function (error) {
                console.error("Username request error:", error);
            });
    }

    if (profilePreviewUrl) {
        URL.revokeObjectURL(profilePreviewUrl);
        profilePreviewUrl = null;
    }

    selectedProfilePicture = null;

    if (profilePictureInput) {
        profilePictureInput.value = "";
    }

    if (avatarUrl && profileAvatarImage) {
        profileAvatarImage.src = avatarUrl;
        profileAvatarImage.hidden = false;

        if (profileAvatarFallback) {
            profileAvatarFallback.hidden = true;
        }
    } else {
        if (profileAvatarImage) {
            profileAvatarImage.removeAttribute("src");
            profileAvatarImage.hidden = true;
        }

        if (profileAvatarFallback) {
            profileAvatarFallback.hidden = false;
        }
    }

    if (profileStatus) profileStatus.textContent = "";
}

if (profileAvatarImage) {
    profileAvatarImage.addEventListener("error", function () {
        profileAvatarImage.hidden = true;

        if (profileAvatarFallback) {
            profileAvatarFallback.hidden = false;
        }
    });
}

if (profilePictureInput) {
    profilePictureInput.addEventListener("change", function () {
        const file = profilePictureInput.files[0];

        if (!file) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif"
        ];

        if (!allowedTypes.includes(file.type)) {
            showMessage(
                profileStatus,
                "Please select a JPG, PNG, WEBP, or GIF image.",
                true
            );

            profilePictureInput.value = "";
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            showMessage(
                profileStatus,
                "Image must be 5 MB or smaller.",
                true
            );

            profilePictureInput.value = "";
            return;
        }

        selectedProfilePicture = file;

        if (profilePreviewUrl) {
            URL.revokeObjectURL(profilePreviewUrl);
        }

        profilePreviewUrl = URL.createObjectURL(file);

        if (profileAvatarImage) {
            profileAvatarImage.src = profilePreviewUrl;
            profileAvatarImage.hidden = false;
        }

        if (profileAvatarFallback) {
            profileAvatarFallback.hidden = true;
        }

        showMessage(
            profileStatus,
            "Photo selected. Tap Save Changes."
        );
    });
}

if (saveProfileBtn) {
    saveProfileBtn.addEventListener("click", async function () {
        if (!currentUser) {
            showMessage(profileStatus, "Please sign in first.", true);
            return;
        }

                const displayName = profileNameInput
            ? profileNameInput.value.trim()
            : "";

        let usernameInput = profileUsernameInput
            ? profileUsernameInput.value.trim().toLowerCase()
            : "";
        const bioInput = profileBioInput ?
            profileBioInput.value.trim() :
            "";

        if (!displayName) {
            showMessage(
                profileStatus,
                "Please enter your display name.",
                true
            );
            return;
        }

        // AUTO-GENERATE USERNAME IF BLANK
        if (!usernameInput) {
            const emailPrefix = currentUser.email 
                ? currentUser.email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '') 
                : 'student';
            const randomSuffix = Math.floor(1000 + Math.random() * 9000);
            usernameInput = `${emailPrefix}_${randomSuffix}`.slice(0, 20);
        }


        if (
            usernameInput &&
            !/^[a-z0-9_]{3,20}$/.test(usernameInput)
        ) {
            showMessage(
                profileStatus,
                "Username must be 3–20 characters using letters, numbers, or underscores.",
                true
            );
            return;
        }

        saveProfileBtn.disabled = true;

        showMessage(profileStatus, "Saving your profile...");

        try {
            let avatarUrl =
                currentUser.user_metadata?.avatar_url || "";

            if (selectedProfilePicture) {
                const file = selectedProfilePicture;

                const extensions = {
                    "image/jpeg": "jpg",
                    "image/png": "png",
                    "image/webp": "webp",
                    "image/gif": "gif"
                };

                const extension = extensions[file.type];

                if (!extension) {
                    throw new Error(
                        "Please use a JPG, PNG, WEBP, or GIF image."
                    );
                }

                const storagePath =
                    currentUser.id +
                    "/profile_" +
                    crypto.randomUUID() +
                    "." +
                    extension;

                const { error: uploadError } = await db.storage
                    .from(BUCKET_NAME)
                    .upload(storagePath, file, {
                        contentType: file.type,
                        upsert: false
                    });

                if (uploadError) throw uploadError;

                const { data: publicData } = db.storage
                    .from(BUCKET_NAME)
                    .getPublicUrl(storagePath);

                avatarUrl = publicData.publicUrl;
            }

            const { data, error } = await db.auth.updateUser({
                data: {
                    display_name: displayName,
                    avatar_url: avatarUrl
                }
            });

            if (error) throw error;

            const { error: profileError } = await db
                .from("profiles")
                .upsert({
                    id: currentUser.id,
                    full_name: displayName,
                    email: currentUser.email,
                    display_name: displayName,
                    avatar_url: avatarUrl
                }, {
                    onConflict: "id"
                });

            if (profileError) throw profileError;

            const publicProfile = {
                id: currentUser.id,
                full_name: displayName,
                display_name: displayName,
                avatar_url: avatarUrl,
                username: usernameInput || null,
                bio: bioInput
            };

            const { error: publicProfileError } = await db
                .from("student_public_profiles")
                .upsert(publicProfile, {
                    onConflict: "id"
                });

            if (publicProfileError) throw publicProfileError;

            if (data.user) {
                currentUser = data.user;
            }

            renderProfile();

            showMessage(
                profileStatus,
                "Profile saved successfully! ✅"
            );
        } catch (error) {
            console.error("Profile save error:", error);

            showMessage(
                profileStatus,
                "Could not save: " + error.message,
                true
            );
        } finally {
            saveProfileBtn.disabled = false;
        }
    });
}


// ============================================
// 16. START THE APP
// ============================================

restoreSession().catch(function (error) {
    console.error("GRADE X startup error:", error);

    showMessage(
        authStatus,
        "GRADE X couldn't restore your session. Refresh the app and try again.",
        true
    );
});

console.log("GRADE X application initialized.");


// ============================================
// GRADE X MENU BUTTON
// ============================================

const menuBtn = getElement("menuBtn");

if (menuBtn) {
    menuBtn.addEventListener("click", function () {
        const menu = getElement("menuPanel");

        if (menu) {
            menu.hidden = !menu.hidden;
        } else {
            console.log("GRADE X: Menu panel not found.");
        }
    });
}

/* ============================================
   GRADE X SOCIAL — MEDIA PREVIEW
============================================ */

(function initGXSocialMediaPreview() {
    const mediaInput = document.getElementById("gxPostMedia");
    const previewBox = document.getElementById("gxPostMediaPreview");
    const imagePreview = document.getElementById("gxPostImagePreview");
    const videoPreview = document.getElementById("gxPostVideoPreview");

    if (!mediaInput || !previewBox || !imagePreview || !videoPreview) {
        return;
    }

    let previewUrl = null;

    mediaInput.addEventListener("change", function () {
        const file = mediaInput.files && mediaInput.files[0];

        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
            previewUrl = null;
        }

        imagePreview.hidden = true;
        videoPreview.hidden = true;
        imagePreview.removeAttribute("src");
        videoPreview.removeAttribute("src");
        previewBox.hidden = true;

        if (!file) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif",
            "video/mp4",
            "video/webm",
            "video/quicktime"
        ];

        if (!allowedTypes.includes(file.type)) {
            alert("Choose a JPG, PNG, WEBP, GIF, MP4, WEBM, or MOV file.");
            mediaInput.value = "";
            return;
        }

        const isVideo = file.type.startsWith("video/");

        const maxSize = isVideo
            ? 50 * 1024 * 1024
            : 10 * 1024 * 1024;

        if (file.size > maxSize) {
            alert(
                isVideo
                    ? "Videos must be 50 MB or smaller."
                    : "Photos must be 10 MB or smaller."
            );

            mediaInput.value = "";
            return;
        }

        previewUrl = URL.createObjectURL(file);

        if (isVideo) {
            videoPreview.src = previewUrl;
            videoPreview.hidden = false;
        } else {
            imagePreview.src = previewUrl;
            imagePreview.hidden = false;
        }

        previewBox.hidden = false;
    });
})();

/* ============================================
   GRADE X SOCIAL — UPLOAD AND PUBLISH POSTS
============================================ */

(function initGXSocialPosting() {
    const form = document.getElementById("gxSocialPostForm");
    const mediaInput = document.getElementById("gxPostMedia");
    const captionInput = document.getElementById("gxPostCaption");
    const publishBtn = document.getElementById("gxPublishPostBtn");
    const statusBox = document.getElementById("gxPostStatus");
    const feed = document.getElementById("gxHomeSocialFeed");

    if (!form || !mediaInput || !captionInput || !publishBtn || !statusBox || !feed) {
        console.warn("GRADE X Social: posting form elements not found.");
        return;
    }

    const CLOUDINARY_URL =
        "https://api.cloudinary.com/v1_1/lmzznasm/auto/upload";

    const UPLOAD_PRESET = "gradex_social";

    function showPostStatus(message, isError) {
        statusBox.textContent = message;
        statusBox.style.color = isError ? "#ff6b81" : "#a78bfa";
    }

    function safeText(value) {
        if (typeof escapeHTML === "function") {
            return escapeHTML(String(value ?? ""));
        }

        return String(value ?? "").replace(/[&<>"']/g, function (char) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            }[char];
        });
    }

    async function loadGXSocialFeed() {
        feed.innerHTML = `
            <div class="empty-feed">
                <div class="empty-icon">💜</div>
                <h3>Loading community...</h3>
                <p>Please wait.</p>
            </div>
        `;

        const { data, error } = await db
            .from("social_posts")
            .select(`
                id,
                user_id,
                media_url,
                media_type,
                caption,
                created_at,
                profiles!social_posts_profile_fk (
                    display_name,
                    full_name,
                    avatar_url
                )
            `)
            .order("created_at", { ascending: false })
            .limit(50);

        if (error) {
            console.error("Social feed error:", error);
            feed.innerHTML = `
                <div class="empty-feed">
                    <h3>Couldn't load posts</h3>
                    <p>Please check your connection and try again.</p>
                    <button type="button" id="gxRetryFeedBtn">Try Again</button>
                </div>
            `;

            const retryBtn = document.getElementById("gxRetryFeedBtn");
            if (retryBtn) {
                retryBtn.addEventListener("click", loadGXSocialFeed);
            }
            return;
        }

        if (!data || data.length === 0) {
            feed.innerHTML = `
                <div class="empty-feed">
                    <div class="empty-icon">💜</div>
                    <h3>No posts yet</h3>
                    <p>Be the first to share something with GRADE X students.</p>
                </div>
            `;
            return;
        }

        feed.innerHTML = data.map(function (post) {
            const profile = post.profiles || {};
            const author = profile.display_name ||
                profile.full_name ||
                "GRADE X Student";

            const caption = safeText(post.caption);
            const safeAuthor = safeText(author);
            const avatarUrl = profile.avatar_url || "";

            let avatar = `<div class="gx-social-avatar">👤</div>`;

            if (
                avatarUrl &&
                /^https:\/\//i.test(avatarUrl)
            ) {
                avatar = `
                    <img
                        class="gx-social-avatar"
                        src="${safeText(avatarUrl)}"
                        alt=""
                        loading="lazy"
                    >
                `;
            }

            let media = "";

            if (
                post.media_type === "image" &&
                /^https:\/\/res\.cloudinary\.com\/lmzznasm\//i.test(post.media_url)
            ) {
                media = `
                    <img
                        class="gx-social-post-media"
                        src="${safeText(post.media_url)}"
                        alt="Photo shared by ${safeAuthor}"
                        loading="lazy"
                    >
                `;
            } else if (
                post.media_type === "video" &&
                /^https:\/\/res\.cloudinary\.com\/lmzznasm\//i.test(post.media_url)
            ) {
                media = `
                    <video
                        class="gx-social-post-media gx-auto-play-video"
                        src="${safeText(post.media_url)}"
                        controls
                        playsinline
                        muted
                        loop
                        preload="metadata"
                    ></video>
                `;
            } else {
                media = `<p>Media unavailable.</p>`;
            }

            const date = post.created_at
                ? safeText(new Date(post.created_at).toLocaleDateString())
                : "";

            return `
                <article class="gx-social-post-card" data-post-id="${safeText(post.id)}">
                    <div class="gx-social-post-author">
                        ${avatar}
                        <div>
                            <strong>${safeAuthor}</strong>
                            <small>${date}</small>
                        </div>
                    </div>

                    ${media}

                    ${caption ? `<p class="gx-social-post-caption">${caption}</p>` : ""}

                    <div class="gx-social-post-actions">
                        <button
                            type="button"
                            class="gx-social-like-btn"
                            data-post-id="${safeText(post.id)}"
                            aria-label="Like post"
                        >♡ <span class="gx-social-like-count">0</span></button>

                        <button
                            type="button"
                            class="gx-social-comment-btn"
                            data-post-id="${safeText(post.id)}"
                        >💬 <span class="gx-social-comment-count">0</span> Comments</button>
                    </div>

                    <div class="gx-social-comments-area" data-post-id="${safeText(post.id)}"></div>
                </article>
            `;
        }).join("");

        await loadGXSocialCounts();
        setupGXSocialVideoPlayback();
    }

    let gxSocialVideoObserver = null;

    function setupGXSocialVideoPlayback() {
        if (gxSocialVideoObserver) {
            gxSocialVideoObserver.disconnect();
        }

        const videos = feed.querySelectorAll(".gx-auto-play-video");

        gxSocialVideoObserver = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                const video = entry.target;

                if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
                    video.play().catch(() => {});
                } else {
                    video.pause();
                }
            });
        }, {
            threshold: [0, 0.6, 1]
        });

        videos.forEach((video) => {
            video.muted = true;
            gxSocialVideoObserver.observe(video);
        });
    }

    async function loadGXSocialCounts() {
        const cards = feed.querySelectorAll(".gx-social-post-card");

        for (const card of cards) {
            const postId = card.dataset.postId;

            const { count: likes, error: likeError } = await db
                .from("social_post_likes")
                .select("*", { count: "exact", head: true })
                .eq("post_id", postId);

            const { count: comments, error: commentError } = await db
                .from("social_post_comments")
                .select("*", { count: "exact", head: true })
                .eq("post_id", postId);

            if (!likeError) {
                const el = card.querySelector(".gx-social-like-count");
                if (el) el.textContent = likes ?? 0;
            }

            if (!commentError) {
                const el = card.querySelector(".gx-social-comment-count");
                if (el) el.textContent = comments ?? 0;
            }
        }
    }

    feed.addEventListener("click", async function (event) {
        const button = event.target.closest(".gx-social-like-btn");
        if (!button) return;

        if (!currentUser) {
            alert("Please sign in to like posts.");
            return;
        }

        const postId = button.dataset.postId;
        button.disabled = true;

        try {
            const { data: existing, error: checkError } = await db
                .from("social_post_likes")
                .select("post_id")
                .eq("post_id", postId)
                .eq("user_id", currentUser.id)
                .maybeSingle();

            if (checkError) throw checkError;

            if (existing) {
                const { error } = await db
                    .from("social_post_likes")
                    .delete()
                    .eq("post_id", postId)
                    .eq("user_id", currentUser.id);

                if (error) throw error;
            } else {
                const { error } = await db
                    .from("social_post_likes")
                    .insert({
                        post_id: postId,
                        user_id: currentUser.id
                    });

                if (error) throw error;
            }

            await loadGXSocialCounts();
        } catch (error) {
            console.error("Like error:", error);
            alert("Couldn't update your like. Please try again.");
        } finally {
            button.disabled = false;
        }
    });

    async function loadGXSocialComments(postId, area) {
        area.innerHTML = "<p>Loading comments...</p>";

        const { data, error } = await db
            .from("social_post_comments")
            .select("id, user_id, content, created_at")
            .eq("post_id", postId)
            .order("created_at", { ascending: true });

        if (error) {
            console.error("Loading comments failed:", error);
            area.innerHTML = "<p>Couldn't load comments. Please try again.</p>";
            return;
        }

        const userIds = [
            ...new Set((data || []).map(comment => comment.user_id).filter(Boolean))
        ];

        const profileById = {};

        if (userIds.length > 0) {
            const { data: profiles, error: profileError } = await db
                .from("profiles")
                .select("id, display_name, full_name, avatar_url")
                .in("id", userIds);

            if (!profileError && profiles) {
                profiles.forEach(profile => {
                    profileById[profile.id] = profile;
                });
            }
        }

        const commentsHTML = (data || []).map(function (comment) {
            const profile = profileById[comment.user_id] || {};

            const author = safeText(
                profile.display_name ||
                profile.full_name ||
                "GRADE X Student"
            );

            let avatar = `
                <div class="gx-social-comment-avatar gx-social-comment-avatar-fallback">
                    👤
                </div>
            `;

            if (
                profile.avatar_url &&
                /^https:\/\//i.test(profile.avatar_url)
            ) {
                avatar = `
                    <img
                        class="gx-social-comment-avatar"
                        src="${safeText(profile.avatar_url)}"
                        alt=""
                        loading="lazy"
                    >
                `;
            }

            const time = comment.created_at
                ? safeText(new Date(comment.created_at).toLocaleString())
                : "";

            return `
                <div class="gx-social-comment">
                    ${avatar}

                    <div class="gx-social-comment-body">
                        <div class="gx-social-comment-meta">
                            <strong>${author}</strong>
                            <small>${time}</small>
                        </div>

                        <p>${safeText(comment.content)}</p>
                    </div>
                </div>
            `;
        }).join("");

        area.innerHTML = `
            <div class="gx-social-comments-list">
                ${commentsHTML || "<p>No comments yet. Start the conversation!</p>"}
            </div>

            ${currentUser ? `
                <form class="gx-social-comment-form" data-post-id="${safeText(postId)}">
                    <input
                        type="text"
                        name="comment"
                        maxlength="2000"
                        placeholder="Write a comment..."
                        required
                    >
                    <button type="submit">Send</button>
                </form>
            ` : `
                <p>Sign in to write a comment.</p>
            `}
        `;
    }

    feed.addEventListener("click", async function (event) {
        const button = event.target.closest(".gx-social-comment-btn");
        if (!button) return;

        const postId = button.dataset.postId;
        const area = feed.querySelector(
            '.gx-social-comments-area[data-post-id="' + postId + '"]'
        );

        if (!area) return;

        if (area.dataset.open === "true") {
            area.dataset.open = "false";
            area.innerHTML = "";
            return;
        }

        area.dataset.open = "true";
        await loadGXSocialComments(postId, area);
    });

    feed.addEventListener("submit", async function (event) {
        const commentForm = event.target.closest(".gx-social-comment-form");
        if (!commentForm) return;

        event.preventDefault();

        if (!currentUser) {
            alert("Please sign in to comment.");
            return;
        }

        const postId = commentForm.dataset.postId;
        const input = commentForm.querySelector('[name="comment"]');
        const content = input.value.trim();

        if (!content) return;

        const sendButton = commentForm.querySelector('button[type="submit"]');
        sendButton.disabled = true;

        try {
            const { error } = await db
                .from("social_post_comments")
                .insert({
                    post_id: postId,
                    user_id: currentUser.id,
                    content: content
                });

            if (error) throw error;

            const area = feed.querySelector(
                '.gx-social-comments-area[data-post-id="' + postId + '"]'
            );

            if (area) {
                await loadGXSocialComments(postId, area);
            }

            await loadGXSocialCounts();
        } catch (error) {
            console.error("Posting comment failed:", error);
            alert("Couldn't send your comment. Please try again.");
            sendButton.disabled = false;
        }
    });

    form.addEventListener("submit", async function (event) {
        event.preventDefault();

        if (!currentUser) {
            showPostStatus("Please sign in before publishing.", true);
            return;
        }

        const file = mediaInput.files && mediaInput.files[0];

        if (!file) {
            showPostStatus("Choose a photo or video first.", true);
            return;
        }

        const isVideo = file.type.startsWith("video/");

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif",
            "video/mp4",
            "video/webm",
            "video/quicktime"
        ];

        if (!allowedTypes.includes(file.type)) {
            showPostStatus("That file type is not supported.", true);
            return;
        }

        const maxSize = isVideo
            ? 50 * 1024 * 1024
            : 10 * 1024 * 1024;

        if (file.size > maxSize) {
            showPostStatus(
                isVideo
                    ? "Videos must be 50 MB or smaller."
                    : "Photos must be 10 MB or smaller.",
                true
            );
            return;
        }

        const caption = captionInput.value.trim();

        publishBtn.disabled = true;
        showPostStatus("Uploading your media...", false);

        try {
            const uploadData = new FormData();
            uploadData.append("file", file);
            uploadData.append("upload_preset", UPLOAD_PRESET);

            const uploadResponse = await fetch(CLOUDINARY_URL, {
                method: "POST",
                body: uploadData
            });

            const uploadResult = await uploadResponse.json();

            if (!uploadResponse.ok || !uploadResult.secure_url) {
                console.error("Cloudinary upload failed:", uploadResult);
                throw new Error(
                    uploadResult.error?.message || "Media upload failed."
                );
            }

            showPostStatus("Media uploaded. Publishing your post...", false);

            const mediaUrl = uploadResult.secure_url;
            const mediaHostIsValid =
                /^https:\/\/res\.cloudinary\.com\/lmzznasm\//i.test(mediaUrl);

            if (!mediaHostIsValid) {
                throw new Error("The uploaded media URL could not be verified.");
            }

            const { error: insertError } = await db
                .from("social_posts")
                .insert({
                    user_id: currentUser.id,
                    media_url: mediaUrl,
                    media_type: isVideo ? "video" : "image",
                    caption: caption
                });

            if (insertError) {
                console.error("Saving social post failed:", insertError);
                throw new Error(insertError.message);
            }

            form.reset();
            mediaInput.dispatchEvent(new Event("change"));

            showPostStatus("Post published successfully! 💜", false);

            await loadGXSocialFeed();

        } catch (error) {
            console.error("GRADE X Social publish error:", error);
            showPostStatus(
                error.message || "Couldn't publish your post. Please try again.",
                true
            );
        } finally {
            publishBtn.disabled = false;
        }
    });

    loadGXSocialFeed();

    db.auth.onAuthStateChange(function (_event, session) {
        if (session && session.user) {
            loadGXSocialFeed();
        }
    });
})();

/* ==========================================
   GRADE X — LOAD MY PROFILE POSTS
========================================== */

async function loadGXProfilePosts() {
    const grid = document.getElementById("gxProfilePostsGrid");
    const postCount = document.getElementById("gxProfilePostCount");

    if (!grid || !currentUser) return;

    grid.innerHTML = '<div class="empty-feed"><p>Loading your posts...</p></div>';

    const { data, error } = await db
        .from("social_posts")
        .select("id, media_url, media_type, caption, created_at")
        .eq("user_id", currentUser.id)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Could not load profile posts:", error);
        grid.innerHTML = '<div class="empty-feed"><p>Could not load your posts. Please try again.</p></div>';
        return;
    }

    if (postCount) {
        postCount.textContent = data.length;
    }

    if (!data.length) {
        grid.innerHTML = '<div class="empty-feed"><p>You have not shared any posts yet.</p></div>';
        return;
    }

    grid.innerHTML = data.map(function(post) {
        const mediaUrl = String(post.media_url || "");
        const safeUrl = mediaUrl.startsWith("https://res.cloudinary.com/lmzznasm/")
            ? mediaUrl
            : "";

        if (!safeUrl) return "";

        const isVideo = post.media_type === "video";

        return `
            <div class="gx-profile-post-item" data-post-id="${post.id}">
                ${
                    isVideo
                        ? `<video
                               src="${safeUrl}"
                               muted
                               playsinline
                               preload="auto"
                               controls
                               style="width:100%;height:100%;object-fit:cover;background:#111;"
                           ></video>`
                        : `<img src="${safeUrl}" alt="Your post" loading="lazy">`
                }
            </div>
        `;
    }).join("");

    if (!grid.innerHTML.trim()) {
        grid.innerHTML = '<div class="empty-feed"><p>No displayable posts found.</p></div>';
    }
}

(function setupGXProfilePostsLoader() {
    const profile = document.getElementById("gxProfileView");

    if (!profile) return;

    const observer = new MutationObserver(function() {
        if (!profile.hidden && currentUser) {
            loadGXProfilePosts();
        }
    });

    observer.observe(profile, {
        attributes: true,
        attributeFilter: ["hidden", "class", "style"]
    });
})();

/* ==========================================
   GRADE X ARENA — PRIVATE MESSAGING
   Matches the current igInbox / igChatScreen HTML
========================================== */
(function () {
  "use strict";

  const el = id => document.getElementById(id);
  const view = el("viewMessages");
  const inbox = el("igInbox");
  const chatScreen = el("igChatScreen");
  const backButton = el("igChatBackBtn");
  const chatAvatar = el("igChatAvatar");
  const chatName = el("igChatName");
  const search = el("gxDMSearch");
  const results = el("gxDMStudentResults");
  const conversationList = el("gxDMConversationList");
  const messagesBox = el("gxDMMessages");
  const composeForm = el("gxDMComposeForm");
  const messageInput = el("gxDMMessageInput");
  const sendButton = composeForm ? composeForm.querySelector('button[type="submit"]') : null;

  if (!view || !inbox || !chatScreen || !backButton || !chatAvatar ||
      !chatName || !search || !results || !conversationList ||
      !messagesBox || !composeForm || !messageInput || !sendButton) {
    console.warn("GRADE X DM: Current messaging HTML is incomplete.");
    return;
  }

  let activeConversation = null;
  let conversations = [];
  let activeFilter = "chats";
  let searchTimer = null;
  let loadingMessages = false;
  let chatStudent = null;

  const tabs = document.createElement("div");
  tabs.className = "gx-dm-tabs";
  [
    { id: "chats", label: "Chats" },
    { id: "requests", label: "Requests" }
  ].forEach(item => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item.label;
    button.dataset.dmFilter = item.id;
    button.addEventListener("click", () => {
      activeFilter = item.id;
      tabs.querySelectorAll("button").forEach(tab =>
        tab.classList.toggle("active", tab === button));
      renderConversationList();
    });
    tabs.appendChild(button);
  });
  conversationList.parentNode.insertBefore(tabs, conversationList);

  function showStatus(container, message) {
    container.replaceChildren();
    const p = document.createElement("p");
    p.className = "gx-dm-status";
    p.textContent = message;
    container.appendChild(p);
  }

  function studentName(student) {
    if (!student) return "GRADE X Student";
    return student.display_name || student.full_name ||
      (student.username ? "@" + student.username : "GRADE X Student");
  }

  function studentHandle(student) {
    return student && student.username ? "@" + student.username : "GRADE X student";
  }

  function makeAvatar(student) {
    const holder = document.createElement("div");
    holder.className = "gx-dm-avatar";
    if (student && student.avatar_url) {
      const img = document.createElement("img");
      img.src = student.avatar_url;
      img.alt = "";
      img.onerror = () => { img.remove(); holder.textContent = "👤"; };
      holder.appendChild(img);
    } else {
      holder.textContent = "👤";
    }
    return holder;
  }

  function showInbox() {
    chatScreen.hidden = true;
    inbox.hidden = false;
    activeConversation = null;
    chatStudent = null;
    messageInput.value = "";
    messageInput.disabled = true;
    sendButton.disabled = true;
  }

  function showChat() {
    inbox.hidden = true;
    chatScreen.hidden = false;
  }

  function getOtherUser(conversation) {
    return conversation.user_a === currentUser.id
      ? conversation.user_b : conversation.user_a;
  }

  function isIncomingRequest(conversation) {
    return conversation.request_status === "pending" &&
      conversation.initiated_by !== currentUser.id;
  }

  function isVisibleInFilter(conversation) {
    if (activeFilter === "requests") return isIncomingRequest(conversation);
    return conversation.request_status === "accepted" ||
      (conversation.request_status === "pending" &&
       conversation.initiated_by === currentUser.id);
  }

  async function searchStudents(query) {
    if (!currentUser) return;
    query = query.trim().replace(/^@/, "");
    if (query.length < 2) {
      results.hidden = true;
      results.replaceChildren();
      return;
    }
    results.hidden = false;
    showStatus(results, "Searching students...");
    const { data, error } = await db.rpc("gx_search_chat_students", { p_query: query });
    if (error) {
      console.error("GX student search:", error);
      showStatus(results, "Could not search students. Please try again.");
      return;
    }
    results.replaceChildren();
    if (!data || !data.length) {
      showStatus(results, "No students found. Check the username and try again.");
      return;
    }
    data.forEach(student => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "gx-dm-student-result";
      const details = document.createElement("span");
      details.className = "gx-dm-student-details";
      const name = document.createElement("strong");
      name.textContent = studentName(student);
      const handle = document.createElement("small");
      handle.textContent = studentHandle(student);
      details.append(name, handle);
      button.append(makeAvatar(student), details);
      button.addEventListener("click", () => startConversation(student));
      results.appendChild(button);
    });
  }

  async function startConversation(student) {
    if (!currentUser || !student || !student.id) return;
    results.hidden = false;
    showStatus(results, "Opening conversation...");
    const { data, error } = await db.rpc("gx_start_conversation", {
      p_other_user: student.id
    });
    if (error) {
      console.error("GX start conversation:", error);
      showStatus(results, error.message || "Could not start this conversation.");
      return;
    }
    results.hidden = true;
    search.value = "";
    const conversationId = typeof data === "string" ? data : data && data.id;
    await loadConversations();
    if (conversationId) await openConversation(conversationId);
  }

  async function loadConversations() {
    if (!currentUser) return;
    conversationList.replaceChildren();
    showStatus(conversationList, "Loading conversations...");
    const { data, error } = await db.from("gx_conversations").select("*")
      .or("user_a.eq." + currentUser.id + ",user_b.eq." + currentUser.id)
      .order("created_at", { ascending: false });
    if (error) {
      console.error("GX load conversations:", error);
      showStatus(conversationList, "Could not load conversations.");
      return;
    }
    conversations = data || [];
    await renderConversationList();
  }

  async function renderConversationList() {
    conversationList.replaceChildren();
    const visible = conversations.filter(isVisibleInFilter);
    const requestCount = conversations.filter(isIncomingRequest).length;
    const requestTab = tabs.querySelector('[data-dm-filter="requests"]');
    if (requestTab) requestTab.textContent = requestCount ? "Requests (" + requestCount + ")" : "Requests";
    if (!visible.length) {
      showStatus(conversationList, activeFilter === "requests"
        ? "No new message requests."
        : "No chats yet. Search for a student to start a conversation.");
      return;
    }
    const ids = [...new Set(visible.map(getOtherUser))];
    const { data: students, error } = await db.from("student_public_profiles")
      .select("id,full_name,display_name,username,avatar_url").in("id", ids);
    if (error) {
      console.error("GX load student names:", error);
      showStatus(conversationList, "Could not load student profiles.");
      return;
    }
    const studentMap = new Map((students || []).map(student => [student.id, student]));
    visible.forEach(conversation => {
      const student = studentMap.get(getOtherUser(conversation));
      const button = document.createElement("button");
      button.type = "button";
      button.className = "gx-dm-conversation";
      const details = document.createElement("span");
      details.className = "gx-dm-student-details";
      const name = document.createElement("strong");
      name.textContent = studentName(student);
      const sub = document.createElement("small");
      sub.textContent = isIncomingRequest(conversation) ? "New message request" :
        conversation.request_status === "pending" ? "Request sent — awaiting response" : studentHandle(student);
      details.append(name, sub);
      button.append(makeAvatar(student), details);
      button.addEventListener("click", () => openConversation(conversation.id));
      conversationList.appendChild(button);
    });
  }

  async function openConversation(conversationId) {
    if (!currentUser) return;
    const conversation = conversations.find(item => item.id === conversationId);
    if (!conversation) {
      await loadConversations();
      return;
    }
    activeConversation = conversationId;
    const otherId = getOtherUser(conversation);
    const { data: student, error } = await db.from("student_public_profiles")
      .select("id,full_name,display_name,username,avatar_url")
      .eq("id", otherId).maybeSingle();
    if (error) console.error("GX open student profile:", error);
    chatStudent = student || null;
    chatAvatar.replaceChildren();
    const avatar = makeAvatar(chatStudent);
    chatAvatar.append(...avatar.childNodes);
    chatName.textContent = studentName(chatStudent);
    showChat();
    const incoming = isIncomingRequest(conversation);
    messageInput.disabled = incoming || conversation.request_status !== "accepted";
    sendButton.disabled = messageInput.disabled;
    const oldNotice = chatScreen.querySelector(".gx-dm-request-panel");
    if (oldNotice) oldNotice.remove();
    if (incoming) {
      const panel = document.createElement("div");
      panel.className = "gx-dm-request-panel";
      const note = document.createElement("p");
      note.textContent = "This student wants to message you. Accept the request to reply.";
      panel.appendChild(note);
      [
        { label: "Accept", accept: true },
        { label: "Decline", accept: false }
      ].forEach(item => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = item.label;
        button.addEventListener("click", async () => {
          button.disabled = true;
          const { error: responseError } = await db.rpc("gx_respond_message_request", {
            p_conversation_id: conversationId, p_accept: item.accept
          });
          if (responseError) {
            console.error("GX respond request:", responseError);
            alert(responseError.message || "Could not update the request.");
            button.disabled = false;
            return;
          }
          await loadConversations();
          if (item.accept) await openConversation(conversationId);
          else showInbox();
        });
        panel.appendChild(button);
      });
      chatScreen.insertBefore(panel, messagesBox);
    }
    await loadMessages(conversationId);
    await renderConversationList();
  }

  async function loadMessages(conversationId) {
    if (!currentUser || loadingMessages) return;
    loadingMessages = true;
    messagesBox.replaceChildren();
    showStatus(messagesBox, "Loading messages...");
    const { data, error } = await db.from("gx_direct_messages")
      .select("id,conversation_id,sender_id,content,created_at,read_at")
      .eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(200);
    loadingMessages = false;
    if (error) {
      console.error("GX load messages:", error);
      showStatus(messagesBox, "Could not load messages.");
      return;
    }
    messagesBox.replaceChildren();
    if (!data || !data.length) {
      showStatus(messagesBox, "No messages yet. Say hello!");
      return;
    }
    data.forEach(message => {
      const bubble = document.createElement("div");
      bubble.className = "gx-dm-bubble " + (message.sender_id === currentUser.id
        ? "gx-dm-bubble-outgoing" : "gx-dm-bubble-incoming");
      const content = document.createElement("p");
      content.textContent = message.content;
      const time = document.createElement("small");
      time.textContent = new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      bubble.append(content, time);
      messagesBox.appendChild(bubble);
    });
    messagesBox.scrollTop = messagesBox.scrollHeight;
    const unreadIds = data.filter(message => message.sender_id !== currentUser.id && !message.read_at)
      .map(message => message.id);
    if (unreadIds.length) {
      const { error: readError } = await db.from("gx_direct_messages")
        .update({ read_at: new Date().toISOString() }).in("id", unreadIds);
      if (readError) console.warn("GX mark messages read:", readError);
    }
  }

  composeForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!currentUser || !activeConversation) return;
    const conversation = conversations.find(item => item.id === activeConversation);
    if (!conversation || conversation.request_status !== "accepted") {
      alert("This conversation must be accepted before you can reply.");
      return;
    }
    const content = messageInput.value.trim();
    if (!content || content.length > 5000) return;
    sendButton.disabled = true;
    const { error } = await db.from("gx_direct_messages").insert({
      conversation_id: activeConversation, sender_id: currentUser.id, content
    });
    sendButton.disabled = false;
    if (error) {
      console.error("GX send message:", error);
      alert(error.message || "Message could not be sent.");
      return;
    }
    messageInput.value = "";
    await loadMessages(activeConversation);
  });

  search.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => searchStudents(search.value).catch(error => {
      console.error("GX student search failed:", error);
    }), 350);
  });

  backButton.addEventListener("click", () => {
    showInbox();
    loadConversations();
  });

  let wasVisible = false;
  if (window.MutationObserver) {
    const observer = new MutationObserver(() => {
      const visible = !view.hidden;
      if (visible && !wasVisible && currentUser) {
        showInbox();
        loadConversations();
      }
      wasVisible = visible;
    });
    observer.observe(view, { attributes: true, attributeFilter: ["hidden", "class", "style"] });
  }

  if (!currentUser) {
    messageInput.disabled = true;
    sendButton.disabled = true;
  }
  if (db.auth && typeof db.auth.onAuthStateChange === "function") {
    db.auth.onAuthStateChange((_event, session) => {
      if (session && session.user && !view.hidden) {
        showInbox();
        loadConversations();
        wasVisible = true;
      } else if (!session || !session.user) {
        conversations = [];
        conversationList.replaceChildren();
        showInbox();
      }
    });
  }
  if (!view.hidden && currentUser) {
    showInbox();
    loadConversations();
    wasVisible = true;
  }
  console.log("GRADE X DM interface connected to current messaging HTML.");
})();

/* ==========================================
   GRADE X — INSTAGRAM FOLLOW & STATS SYSTEM
========================================== */

async function loadProfileFollowStats(profileUserId, followerElId, followingElId) {
    const followerEl = document.getElementById(followerElId);
    const followingEl = document.getElementById(followingElId);

    if (!profileUserId) return;

    // Fetch Followers count
    const { count: followers } = await db
        .from("gx_follows")
        .select("*", { count: "exact", head: true })
        .eq("following_id", profileUserId);

    // Fetch Following count
    const { count: following } = await db
        .from("gx_follows")
        .select("*", { count: "exact", head: true })
        .eq("follower_id", profileUserId);

    if (followerEl) followerEl.textContent = followers || 0;
    if (followingEl) followingEl.textContent = following || 0;
}

async function setupPublicStudentFollow(profileUserId) {
    const container = document.getElementById("publicStudentFollowContainer");
    const btn = document.getElementById("publicStudentFollowBtn");

    if (!container || !btn || !currentUser) {
        if (container) container.hidden = true;
        return;
    }

    // Hide follow button if viewing your own profile
    if (currentUser.id === profileUserId) {
        container.hidden = true;
        return;
    }

    container.hidden = false;

    // Check if current user already follows this student
    const { data: existing } = await db
        .from("gx_follows")
        .select("*")
        .eq("follower_id", currentUser.id)
        .eq("following_id", profileUserId)
        .maybeSingle();

    let isFollowing = !!existing;
    updateFollowBtnUI(btn, isFollowing);

    // Clean clone to prevent duplicate event listeners
    const newBtn = btn.cloneNode(true);
    btn.parentNode.replaceChild(newBtn, btn);

    newBtn.addEventListener("click", async function () {
        newBtn.disabled = true;

        if (isFollowing) {
            // Unfollow action
            const { error } = await db
                .from("gx_follows")
                .delete()
                .eq("follower_id", currentUser.id)
                .eq("following_id", profileUserId);

            if (!error) {
                isFollowing = false;
                updateFollowBtnUI(newBtn, false);
                loadProfileFollowStats(profileUserId, "publicStudentFollowerCount", "publicStudentFollowingCount");
            }
        } else {
            // Follow action
            const { error } = await db
                .from("gx_follows")
                .insert({
                    follower_id: currentUser.id,
                    following_id: profileUserId
                });

            if (!error) {
                isFollowing = true;
                updateFollowBtnUI(newBtn, true);
                loadProfileFollowStats(profileUserId, "publicStudentFollowerCount", "publicStudentFollowingCount");
            }
        }
        newBtn.disabled = false;
    });
}

function updateFollowBtnUI(btn, isFollowing) {
    if (isFollowing) {
        btn.textContent = "Following";
        btn.classList.add("is-following");
    } else {
        btn.textContent = "Follow";
        btn.classList.remove("is-following");
    }
}
/* ==========================================
   GRADE X — INSTAGRAM FOLLOW & STATS SYSTEM
========================================== */

async function loadProfileFollowStats(profileUserId, followerElId, followingElId) {
    const followerEl = document.getElementById(followerElId);
    const followingEl = document.getElementById(followingElId);

    if (!profileUserId) return;

    const { count: followers, error: followerError } = await db
        .from("gx_follows")
        .select("*", { count: "exact", head: true })
        .eq("following_id", profileUserId);

    const { count: following, error: followingError } = await db
        .from("gx_follows")
        .select("*", { count: "exact", head: true })
        .eq("follower_id", profileUserId);

    if (followerError) console.error("Error loading followers:", followerError);
    if (followingError) console.error("Error loading following:", followingError);

    if (followerEl) followerEl.textContent = followers || 0;
    if (followingEl) followingEl.textContent = following || 0;
}

async function setupPublicStudentFollow(profileUserId) {
    const btn = document.getElementById("publicStudentFollowBtn");
    if (!btn) return;

    // Force button to stay visible
    btn.style.display = "block";
    btn.disabled = false;

    // Hide if viewing your own profile
    if (currentUser && currentUser.id === profileUserId) {
        btn.style.display = "none";
        return;
    }

    let isFollowing = false;

    if (currentUser && currentUser.id) {
        const { data: existing } = await db
            .from("gx_follows")
            .select("*")
            .eq("follower_id", currentUser.id)
            .eq("following_id", profileUserId)
            .maybeSingle();

        isFollowing = !!existing;
    }

    updateFollowBtnUI(btn, isFollowing);

    // Clean clone to prevent duplicate event listeners
    const newBtn = btn.cloneNode(true);
    btn.parentNode.replaceChild(newBtn, btn);

    newBtn.addEventListener("click", async function () {
        if (!currentUser || !currentUser.id) {
            alert("Please sign in to follow students.");
            return;
        }

        newBtn.disabled = true;

        if (isFollowing) {
            const { error } = await db
                .from("gx_follows")
                .delete()
                .eq("follower_id", currentUser.id)
                .eq("following_id", profileUserId);

            if (!error) {
                isFollowing = false;
                updateFollowBtnUI(newBtn, false);
                await loadProfileFollowStats(profileUserId, "publicStudentFollowerCount", "publicStudentFollowingCount");
            } else {
                alert("Unfollow failed: " + error.message);
            }
        } else {
            const { error } = await db
                .from("gx_follows")
                .insert({
                    follower_id: currentUser.id,
                    following_id: profileUserId
                });

            if (!error) {
                isFollowing = true;
                updateFollowBtnUI(newBtn, true);
                await loadProfileFollowStats(profileUserId, "publicStudentFollowerCount", "publicStudentFollowingCount");
            } else {
                alert("Follow failed: " + error.message);
            }
        }
        newBtn.disabled = false;
    });
}

function updateFollowBtnUI(btn, isFollowing) {
    if (isFollowing) {
        btn.textContent = "Following";
        btn.classList.add("is-following");
        btn.style.background = "#333";
    } else {
        btn.textContent = "Follow";
        btn.classList.remove("is-following");
        btn.style.background = "";
    }
}
{}
// Auto-hide splash screen fallback after startup or max 3 seconds
window.addEventListener("load", function () {
    setTimeout(function () {
        const splash = document.getElementById("gx-splash");
        if (splash && !splash.classList.contains("gx-hide")) {
            splash.classList.add("gx-hide");
            setTimeout(function () {
                splash.hidden = true;
            }, 700);
        }
    }, 2500);
});