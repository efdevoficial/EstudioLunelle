// Catálogo da loja: adicionar, editar, excluir e ocultar produtos
import { db } from "../firebase/config.js";
import {
    collection, onSnapshot, doc, addDoc, updateDoc, deleteDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

const $ = id => document.getElementById(id);
let items = [];
let editing = null;

const esc = v => String(v ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const src = v => !v ? "../assets/logo/sol.png" : /^(https?:|data:)/i.test(v) ? v : `../${v.replace(/^\.?\//, "")}`;
const fail = error => {
    console.error(error);
    alert("Não foi possível salvar a alteração. Verifique a internet e as regras do Firestore.");
};

// Reduz a foto para caber no Firestore (dispensa o Firebase Storage)
async function compress(file) {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 800 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = img.width * scale;
    canvas.height = img.height * scale;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", 0.8);
    if (data.length > 700000) throw new Error("Foto muito grande. Escolha outra.");
    return data;
}

function render() {
    const term = $("adminSearch").value.toLowerCase();
    const list = items.filter(p => String(p.nome || "").toLowerCase().includes(term));

    $("adminProducts").innerHTML = list.map(p => `
        <article class="admin-product">
            <img src="${esc(src(p.imagem))}" alt="">
            <strong>${esc(p.nome)}</strong>
            <span>${Number(p.preco || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                · ${p.ativo === false ? "Oculto" : "Na loja"}</span>
            <div class="row" data-id="${esc(p.id)}">
                <button type="button" data-do="edit">Editar</button>
                <button type="button" data-do="toggle">${p.ativo === false ? "Mostrar" : "Ocultar"}</button>
                <button type="button" data-do="delete">Excluir</button>
            </div>
        </article>`).join("") || "<p>Nenhum produto. Use “Adicionar produto”.</p>";
}

function openForm(p) {
    editing = p || null;
    const f = $("productForm");
    f.reset();
    for (const key of ["nome", "descricao", "preco", "badge"]) f.elements[key].value = p?.[key] ?? "";
    f.elements.categoria.value = p?.categoria || "papelaria";
    f.elements.destaque.checked = p?.destaque === true;
    f.elements.ativo.checked = p?.ativo !== false;
    $("preview").hidden = !p?.imagem;
    $("preview").src = src(p?.imagem);
    $("formTitle").textContent = p ? "Editar produto" : "Novo produto";
    $("formError").textContent = "";
    $("productDialog").showModal();
}

async function save(event) {
    event.preventDefault();
    const f = event.target.elements;
    const button = event.submitter;
    button.disabled = true;

    try {
        const file = f.foto.files[0];
        const data = {
            nome: f.nome.value.trim(),
            descricao: f.descricao.value.trim(),
            preco: Number(f.preco.value),
            categoria: f.categoria.value,
            badge: f.badge.value.trim(),
            destaque: f.destaque.checked,
            ativo: f.ativo.checked,
            imagem: file ? await compress(file) : f.link.value.trim() || editing?.imagem || "",
            atualizadoEm: serverTimestamp()
        };
        if (editing) await updateDoc(doc(db, "produtos", editing.id), data);
        else await addDoc(collection(db, "produtos"), data);
        $("productDialog").close();
    } catch (error) {
        console.error(error);
        $("formError").textContent = `Não foi possível salvar. ${error.message}`;
    } finally {
        button.disabled = false;
    }
}

export function initCatalog() {
    document.querySelector(".admin-tabs").addEventListener("click", e => {
        const tab = e.target.dataset.tab;
        if (!tab) return;
        document.querySelectorAll("[data-tab]").forEach(b => {
            b.setAttribute("aria-pressed", String(b.dataset.tab === tab));
            $(`tab-${b.dataset.tab}`).hidden = b.dataset.tab !== tab;
        });
    });

    $("newProduct").addEventListener("click", () => openForm());
    $("cancelProduct").addEventListener("click", () => $("productDialog").close());
    $("productForm").addEventListener("submit", save);
    $("adminSearch").addEventListener("input", render);

    $("adminProducts").addEventListener("click", e => {
        const action = e.target.dataset.do;
        const p = items.find(x => x.id === e.target.parentElement.dataset.id);
        if (!action || !p) return;
        if (action === "edit") openForm(p);
        if (action === "toggle") updateDoc(doc(db, "produtos", p.id), { ativo: p.ativo === false }).catch(fail);
        if (action === "delete" && confirm(`Excluir “${p.nome}” de vez?`)) {
            deleteDoc(doc(db, "produtos", p.id)).catch(fail);
        }
    });

    onSnapshot(collection(db, "produtos"), snap => {
        items = snap.docs.map(d => ({ id: d.id, ...d.data() }))
            .sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR"));
        render();
    }, fail);
}
