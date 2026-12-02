// ── i18n: lightweight, dependency-free UI translation ──────────────────────
// Loaded inside globals.js' IIFE (see build.js). The dictionary is keyed by the
// English (Canada) source string; each value is [Canadian French, Brazilian
// Portuguese]. Translating happens on DOM text nodes and on the few attributes
// that carry user-visible copy, so it covers both the static template and the
// HTML that dialogs/menus build at runtime.
//
// Storage is deliberately shared with the existing rhythm-game language chips:
// `pauta_lang` keeps the short code (en/pt/fr) and `pauta_locale` keeps the
// full BCP-47 tag used by document.documentElement.lang.

const I18N = (() => {
  const LOCALES = ['en-CA', 'fr-CA', 'pt-BR'];
  const BY_SHORT = { en: 'en-CA', fr: 'fr-CA', pt: 'pt-BR' };
  const IDX = { 'fr-CA': 0, 'pt-BR': 1 };
  const LANG_KEY = 'pauta_lang';
  const LOCALE_KEY = 'pauta_locale';

  const E = (fr, pt) => [fr, pt];
  const D = {
    // ── Template / global ──────────────────────────────────────────────────
    "Pauta — Score Editor": E("Pauta — Éditeur de partitions", "Pauta — Editor de partituras"),
    "Loading notation engine…": E("Chargement du moteur de notation…", "Carregando o motor de notação…"),
    "Loading VexFlow…": E("Chargement de VexFlow…", "Carregando o VexFlow…"),
    "Loading JSZip…": E("Chargement de JSZip…", "Carregando o JSZip…"),
    "Starting Pauta…": E("Lancement de Pauta…", "Iniciando o Pauta…"),
    "Free to use. Tips are voluntary and grant no extra rights.": E("Utilisation gratuite. Les dons sont volontaires et n'accordent aucun droit supplémentaire.", "Uso gratuito. Doações são voluntárias e não concedem direitos adicionais."),
    "Support Preludio (optional)": E("Soutenir Preludio (facultatif)", "Apoie o Preludio (opcional)"),
    "Learn & Practice": E("Apprendre et pratiquer", "Aprender e praticar"),
    "Learning activities, practice and progress": E("Activités d'apprentissage, pratique et progrès", "Atividades de aprendizagem, prática e progresso"),
    "New": E("Nouveau", "Novo"),
    "New score": E("Nouvelle partition", "Nova partitura"),
    "New Score": E("Nouvelle partition", "Nova partitura"),
    "File": E("Fichier", "Arquivo"),
    "Open, save, export scores": E("Ouvrir, enregistrer, exporter des partitions", "Abrir, salvar, exportar partituras"),
    "Edit": E("Modifier", "Editar"),
    "Undo, redo, cut, copy, paste": E("Annuler, rétablir, couper, copier, coller", "Desfazer, refazer, cortar, copiar, colar"),
    "Score": E("Partition", "Partitura"),
    "Key signature, time signature, transpose, assignments": E("Armure de clé, mesure, transposition, devoirs", "Armadura de clave, compasso, transposição, tarefas"),
    "View": E("Affichage", "Exibir"),
    "Display options, difficulty, view settings": E("Options d'affichage, difficulté, réglages de la vue", "Opções de exibição, dificuldade, configurações de visualização"),
    "More": E("Plus", "Mais"),
    "Composing and tools": E("Composition et outils", "Composição e ferramentas"),
    "Input": E("Saisie", "Entrada"),
    "Toggle input mode": E("Basculer le mode de saisie", "Alternar modo de entrada"),
    "Toggle note-input mode": E("Basculer le mode de saisie des notes", "Alternar modo de entrada de notas"),
    "Untitled Score": E("Partition sans titre", "Partitura sem título"),
    "Double-tap to edit": E("Double-touchez pour modifier", "Toque duas vezes para editar"),
    "Help & tips (?)": E("Aide et conseils (?)", "Ajuda e dicas (?)"),
    "Help & Tips": E("Aide et conseils", "Ajuda e dicas"),
    "Keyboard shortcuts": E("Raccourcis clavier", "Atalhos de teclado"),
    "Close": E("Fermer", "Fechar"),
    "Cancel": E("Annuler", "Cancelar"),
    "Apply": E("Appliquer", "Aplicar"),
    "Done": E("Terminé", "Concluído"),
    "Add": E("Ajouter", "Adicionar"),
    "Remove": E("Supprimer", "Remover"),
    "Clear": E("Effacer", "Limpar"),
    "Select": E("Sélection", "Seleção"),
    "Save": E("Enregistrer", "Salvar"),
    "Create": E("Créer", "Criar"),
    "Export": E("Exporter", "Exportar"),
    "Language": E("Langue", "Idioma"),
    "Interface language": E("Langue de l'interface", "Idioma da interface"),
    "Email": E("Courriel", "E-mail"),
    "E-mail": E("Courriel", "E-mail"),
    "Center": E("Centre", "Centro"),
    "Color": E("Couleur", "Cor"),
    "Colour": E("Couleur", "Cor"),

    // ── Transport / palette / panels ────────────────────────────────────────
    "Rewind": E("Reculer", "Voltar ao início"),
    "Rewind to start (Home)": E("Revenir au début (Origine)", "Retornar ao início (Home)"),
    "Play or pause": E("Lecture ou pause", "Reproduzir ou pausar"),
    "Play or pause (Space)": E("Lecture ou pause (Espace)", "Reproduzir ou pausar (Espaço)"),
    "Stop playback": E("Arrêter la lecture", "Parar a reprodução"),
    "Drag to change tempo": E("Glisser pour changer le tempo", "Arraste para alterar o andamento"),
    "Tempo in beats per minute": E("Tempo en battements par minute", "Andamento em batidas por minuto"),
    "Tempo in BPM": E("Tempo en BPM", "Andamento em BPM"),
    "Playback position": E("Position de lecture", "Posição da reprodução"),
    "Metronome": E("Métronome", "Metrônomo"),
    "Toggle metronome": E("Activer/désactiver le métronome", "Alternar metrônomo"),
    "Metronome subdivision": E("Subdivision du métronome", "Subdivisão do metrônomo"),
    "Count-in": E("Décompte", "Contagem inicial"),
    "Toggle count-in": E("Activer/désactiver le décompte", "Alternar contagem inicial"),
    "Count-in (1 measure before playback)": E("Décompte (1 mesure avant la lecture)", "Contagem inicial (1 compasso antes da reprodução)"),
    "Mixer": E("Métronome et mixage", "Misturador"),
    "Open mixer & MIDI settings": E("Ouvrir le mixage et les réglages MIDI", "Abrir o misturador e as configurações MIDI"),
    "Zoom out": E("Dézoomer", "Diminuir zoom"),
    "Zoom in": E("Zoomer", "Aumentar zoom"),
    "Reset zoom": E("Réinitialiser le zoom", "Redefinir zoom"),
    "Hide Palette": E("Masquer la palette", "Ocultar paleta"),
    "Show Palette": E("Afficher la palette", "Mostrar paleta"),
    "Dot": E("Point", "Ponto"),
    "Sharp": E("Dièse", "Sustenido"),
    "Flat": E("Bémol", "Bemol"),
    "Natural": E("Bécarre", "Natural"),
    "Triplet": E("Triolet", "Tercina"),
    "Chord": E("Accord", "Acorde"),
    "Voice": E("Voix", "Voz"),
    "Whole": E("Ronde", "Semibreve"),
    "Half": E("Blanche", "Mínima"),
    "Quarter": E("Noire", "Semínima"),
    "8th": E("Croche", "Colcheia"),
    "16th": E("Double-croche", "Semicolcheia"),
    "32nd": E("Triple-croche", "Fusa"),
    "64th": E("Quadruple-croche", "Semifusa"),
    "Oct ↓": E("Oct ↓", "Oit ↓"),
    "Oct ↑": E("Oct ↑", "Oit ↑"),
    "Rest": E("Soupir", "Pausa"),
    "Octave 4": E("Octave 4", "Oitava 4"),
    "𝅘 Solfege": E("𝅘 Solfège", "𝅘 Solfejo"),
    "Measure": E("Mesure", "Compasso"),
    "Add Measure at End": E("Ajouter une mesure à la fin", "Adicionar compasso no fim"),
    "Line Break": E("Saut de ligne", "Quebra de linha"),
    "Continuous": E("Continu", "Contínuo"),
    "Beat": E("Temps", "Tempo"),
    "Key": E("Tonalité", "Tonalidade"),
    "Time": E("Mesure", "Compasso"),
    "Practice": E("Pratique", "Prática"),
    "Practice Mode": E("Mode pratique", "Modo de prática"),
    "Stop Practice": E("Arrêter la pratique", "Parar a prática"),
    "Search": E("Rechercher", "Pesquisar"),
    "Search Palette": E("Rechercher dans la palette", "Pesquisar na paleta"),
    "Search notation elements…": E("Rechercher des éléments de notation…", "Pesquisar elementos de notação…"),
    "Search tips…": E("Conseils de recherche…", "Dicas de pesquisa…"),
    "Marks": E("Nuances", "Dinâmicas"),
    "Artic": E("Artic.", "Artic."),
    "Lines": E("Lignes", "Linhas"),
    "Text": E("Texte", "Texto"),
    "Clef": E("Clé", "Clave"),
    "Bars": E("Barres", "Barras"),
    "Tempo": E("Tempo", "Andamento"),
    "Dynamics": E("Nuances", "Dinâmicas"),
    "Quiet": E("Doux", "Suave"),
    "Moderate": E("Modéré", "Moderado"),
    "Loud": E("Forte", "Forte"),
    "Special": E("Spécial", "Especial"),
    "Articulations": E("Articulations", "Articulações"),
    "Common": E("Courants", "Comuns"),
    "Combinations": E("Combinaisons", "Combinações"),
    "Other": E("Autres", "Outros"),
    "Fingering": E("Doigté", "Dedilhado"),
    "Select a note, then tap a number to add or remove fingering.": E("Sélectionnez une note, puis touchez un chiffre pour ajouter ou retirer le doigté.", "Selecione uma nota e toque em um número para adicionar ou remover a digitção."),
    "Thumb": E("Pouce", "Polegar"),
    "Index": E("Index", "Indicador"),
    "Middle": E("Majeur", "Médio"),
    "Ring": E("Annulaire", "Anular"),
    "Pinky": E("Auriculaire", "Mínimo"),
    "Phrase": E("Phrase", "Frase"),
    "Tie": E("Liaison", "Ligadura"),
    "Slur": E("Phrasé", "Ligação"),
    "Tools": E("Outils", "Ferramentas"),
    "Eraser": E("Gomme", "Borracha"),
    "Treble": E("Sol", "Sol"),
    "Bass": E("Fa", "Fá"),
    "Alto": E("Alto", "Alto"),
    "Tenor": E("Ténor", "Tenor"),
    "Percussion": E("Percussion", "Percussão"),
    "Key Signature": E("Armure de clé", "Armadura de clave"),
    "Time Signature": E("Mesure", "Compasso"),
    "Barlines": E("Barres de mesure", "Barras de compasso"),
    "Barline Type": E("Type de barre", "Tipo de barra"),
    "Normal": E("Normale", "Normal"),
    "Double": E("Double", "Dupla"),
    "Final": E("Finale", "Final"),
    "Rep. Start": E("Début rép.", "Início rep."),
    "Rep. End": E("Fin rép.", "Fim rep."),
    "Rep. Both": E("Rép. les deux", "Rep. ambas"),
    "✓ Show on score": E("✓ Afficher sur la partition", "✓ Mostrar na partitura"),
    "Slow": E("Lent", "Lento"),
    "Medium": E("Modéré", "Médio"),
    "Fast": E("Rapide", "Rápido"),
    "Staff Text": E("Texte de portée", "Texto do pentagrama"),
    "✎ Add Text Annotation": E("✎ Ajouter une annotation", "✎ Adicionar anotação"),
    "✕ Remove Text": E("✕ Supprimer le texte", "✕ Remover texto"),
    "Chord Symbol": E("Symbole d'accord", "Símbolo de acorde"),
    "𝄢 Add / Edit Chord": E("𝄢 Ajouter / modifier l'accord", "𝄢 Adicionar / editar acorde"),
    "✕ Remove Chord": E("✕ Supprimer l'accord", "✕ Remover acorde"),
    "Rehearsal Mark": E("Repère de répétition", "Marca de ensaio"),
    "Letter": E("Lettre", "Letra"),
    "Number": E("Nombre", "Número"),
    "Custom": E("Personnalisé", "Personalizado"),
    "Navigation Markers": E("Repères de navigation", "Marcadores de navegação"),
    "Lyrics": E("Paroles", "Letra"),
    "✎ Edit Lyric": E("✎ Modifier les paroles", "✎ Editar letra"),
    "✕ Remove": E("✕ Supprimer", "✕ Remover"),
    "Font": E("Police", "Fonte"),
    "Size": E("Taille", "Tamanho"),
    "Select a note, tap Edit Lyric.": E("Sélectionnez une note, puis touchez Modifier les paroles.", "Selecione uma nota e toque em Editar letra."),
    "Dash (–) → next syllable": E("Tiret (–) → syllabe suivante", "Traço (–) → próxima sílaba"),
    "Space → next word": E("Espace → mot suivant", "Espaço → próxima palavra"),

    // ── Accessible names / tooltips ─────────────────────────────────────────
    "Quadruple piano": E("Piano quadruple", "Piano quádruplo"),
    "Triple piano": E("Piano triple", "Piano triplo"),
    "Pianissimo": E("Pianissimo", "Pianíssimo"),
    "Piano": E("Piano", "Piano"),
    "Mezzo piano": E("Mezzo piano", "Mezzo-piano"),
    "Mezzo forte": E("Mezzo forte", "Mezzo-forte"),
    "Forte": E("Forte", "Forte"),
    "Fortissimo": E("Fortissimo", "Fortíssimo"),
    "Triple forte": E("Forte triple", "Forte triplo"),
    "Quadruple forte": E("Forte quadruple", "Forte quádruplo"),
    "Sforzando": E("Sforzando", "Sforzando"),
    "Forte piano": E("Forte piano", "Forte-piano"),
    "Sforzando piano": E("Sforzando piano", "Sforzando-piano"),
    "Rinforzando": E("Rinforzando", "Rinforzando"),
    "Staccato": E("Staccato", "Staccato"),
    "Accent": E("Accent", "Acento"),
    "Tenuto": E("Tenuto", "Tenuto"),
    "Marcato": E("Marcato", "Marcato"),
    "Portato": E("Portato", "Portato"),
    "Tenuto accent": E("Accent tenuto", "Acento tenuto"),
    "Staccato accent": E("Accent staccato", "Acento staccato"),
    "Martellato": E("Martellato", "Martellato"),
    "Fermata": E("Fermata", "Fermata"),
    "Staccatissimo": E("Staccatissimo", "Staccatíssimo"),
    "Trill": E("Trille", "Trilho"),
    "Remove articulation": E("Supprimer l'articulation", "Remover articulação"),
    "Fingering thumb": E("Doigté : pouce", "Dedilhado: polegar"),
    "Fingering index": E("Doigté : index", "Dedilhado: indicador"),
    "Fingering middle": E("Doigté : majeur", "Dedilhado: médio"),
    "Fingering ring": E("Doigté : annulaire", "Dedilhado: anular"),
    "Fingering pinky": E("Doigté : auriculaire", "Dedilhado: mínimo"),
    "Remove fingering": E("Supprimer le doigté", "Remover dedilhado"),
    "Tie notes": E("Lier les notes", "Ligar notas"),
    "Slur notes": E("Phraser les notes", "Agrupar notas"),
    "Crescendo": E("Crescendo", "Crescendo"),
    "Diminuendo": E("Diminuendo", "Diminuendo"),
    "Treble clef": E("Clé de sol", "Clave de sol"),
    "Bass clef": E("Clé de fa", "Clave de fá"),
    "Alto C clef": E("Clé d'ut alto", "Clave de dó alto"),
    "Tenor C clef": E("Clé d'ut ténor", "Clave de dó tenor"),
    "Percussion clef": E("Clé de percussion", "Clave de percussão"),
    "Remove clef": E("Supprimer la clé", "Remover clave"),
    "Key of F major 1 flat": E("Tonalité de fa majeur : 1 bémol", "Tonalidade de fá maior: 1 bemol"),
    "Key of B flat major 2 flats": E("Tonalité de si bémol majeur : 2 bémols", "Tonalidade de si bemol maior: 2 bemóis"),
    "Key of E flat major 3 flats": E("Tonalité de mi bémol majeur : 3 bémols", "Tonalidade de mi bemol maior: 3 bemóis"),
    "Key of A flat major 4 flats": E("Tonalité de la bémol majeur : 4 bémols", "Tonalidade de lá bemol maior: 4 bemóis"),
    "Key of C major no sharps or flats": E("Tonalité de do majeur : aucun dièse ni bémol", "Tonalidade de dó maior: nenhum sustenido ou bemol"),
    "Key of G major 1 sharp": E("Tonalité de sol majeur : 1 dièse", "Tonalidade de sol maior: 1 sustenido"),
    "Key of D major 2 sharps": E("Tonalité de ré majeur : 2 dièses", "Tonalidade de ré maior: 2 sustenidos"),
    "Key of A major 3 sharps": E("Tonalité de la majeur : 3 dièses", "Tonalidade de lá maior: 3 sustenidos"),
    "Key of E major 4 sharps": E("Tonalité de mi majeur : 4 dièses", "Tonalidade de mi maior: 4 sustenidos"),
    "More key signatures": E("Plus d'armures de clé", "Mais armaduras de clave"),
    "More time signatures": E("Plus de mesures", "Mais fórmulas de compasso"),
    "Normal barline": E("Barre simple", "Barra simples"),
    "Double barline": E("Barre double", "Barra dupla"),
    "Final barline": E("Barre finale", "Barra final"),
    "Repeat start barline": E("Début de reprise", "Início de repetição"),
    "Repeat end barline": E("Fin de reprise", "Fim de repetição"),
    "Repeat both barline": E("Reprise complète", "Repetição completa"),
    "Add staff text annotation": E("Ajouter une annotation de portée", "Adicionar anotação ao pentagrama"),
    "Remove staff text": E("Supprimer le texte de portée", "Remover texto do pentagrama"),
    "Add or edit chord symbol": E("Ajouter ou modifier un symbole d'accord", "Adicionar ou editar símbolo de acorde"),
    "Remove chord symbol": E("Supprimer le symbole d'accord", "Remover símbolo de acorde"),
    "Rehearsal mark letter": E("Repère de répétition : lettre", "Marca de ensaio: letra"),
    "Rehearsal mark number": E("Repère de répétition : nombre", "Marca de ensaio: número"),
    "Custom rehearsal mark": E("Repère personnalisé", "Marca personalizada"),
    "Remove rehearsal mark": E("Supprimer le repère", "Remover marca"),
    "Segno marker": E("Repère segno", "Marcador segno"),
    "Coda marker": E("Repère coda", "Marcador coda"),
    "Fine marker": E("Repère fine", "Marcador fine"),
    "Da Capo": E("Da Capo", "Da Capo"),
    "Dal Segno": E("Dal Segno", "Dal Segno"),
    "Clear navigation markers": E("Effacer les repères de navigation", "Limpar marcadores de navegação"),
    "Edit lyrics": E("Modifier les paroles", "Editar letra"),
    "Remove lyrics": E("Supprimer les paroles", "Remover letra"),

    // ── Menus & dialogs ─────────────────────────────────────────────────────
    "Undo": E("Annuler", "Desfazer"),
    "Redo": E("Rétablir", "Refazer"),
    "Cut": E("Couper", "Cortar"),
    "Copy": E("Copier", "Copiar"),
    "Paste": E("Coller", "Colar"),
    "Copy, paste, cut": E("Copier, coller, couper", "Copiar, colar, cortar"),
    "Transpose…": E("Transposer…", "Transpor…"),
    "Transpose": E("Transposer", "Transpor"),
    "Add Instrument": E("Ajouter un instrument", "Adicionar instrumento"),
    "Pickup Measure": E("Mesure d'appel", "Compasso de pickup"),
    "Score Info": E("Infos de la partition", "Informações da partitura"),
    "Title & Composer": E("Titre et compositeur", "Título e compositor"),
    "Print / Export PDF…": E("Imprimer / Exporter en PDF…", "Imprimir / Exportar PDF…"),
    "Print or Export PDF": E("Imprimer ou exporter en PDF", "Imprimir ou exportar PDF"),
    "Print / Save as PDF": E("Imprimer / Enregistrer en PDF", "Imprimir / Salvar como PDF"),
    "Export high-resolution PDF": E("Exporter un PDF haute résolution", "Exportar PDF de alta resolução"),
    "Choose how you want to share this score.": E("Choisissez comment partager cette partition.", "Escolha como deseja compartilhar esta partitura."),
    "Open Score": E("Ouvrir une partition", "Abrir partitura"),
    "Export Audio": E("Exporter l'audio", "Exportar áudio"),
    "Share and export": E("Partager et exporter", "Compartilhar e exportar"),
    "Generate Scale / Arpeggio": E("Générer gamme / arpège", "Gerar escala / arpejo"),
    "Generate": E("Générer", "Gerar"),
    "Rhythm Composer": E("Composeur de rythmes", "Compositor de ritmos"),
    "Melody Composer": E("Composeur de mélodies", "Compositor de melodias"),
    "Melody Composition": E("Composition mélodique", "Composição melódica"),
    "Rhythm Composition": E("Composition rythmique", "Composição rítmica"),
    "Start Composing": E("Commencer à composer", "Começar a compor"),
    "Calibrate Audio Latency": E("Calibrer la latence audio", "Calibrar a latência de áudio"),
    "Audio Latency Calibration": E("Calibration de la latence audio", "Calibração da latência de áudio"),
    "Calibration complete": E("Calibration terminée", "Calibração concluída"),
    "Calibration failed — offset too large. Using 0ms.": E("Calibration échouée — décalage trop grand. 0 ms utilisé.", "Falha na calibração — deslocamento muito grande. Usando 0 ms."),
    "Parts": E("Parties", "Partes"),
    "No instruments available for this teaching kit.": E("Aucun instrument disponible pour ce kit pédagogique.", "Nenhum instrumento disponível para este kit didático."),
    "Show all": E("Afficher tout", "Mostrar tudo"),
    "Practice Settings": E("Réglages de pratique", "Configurações de prática"),
    "Mic Level": E("Niveau du micro", "Nível do microfone"),
    "Sensitivity": E("Sensibilité", "Sensibilidade"),
    "Metronome": E("Métronome", "Metrônomo"),
    "Loop": E("Boucle", "Loop"),
    "Loop Start": E("Début de boucle", "Início do loop"),
    "Loop End": E("Fin de boucle", "Fim do loop"),
    "Transpose": E("Transposer", "Transpor"),
    "Practice this score": E("Pratiquer cette partition", "Praticar esta partitura"),
    "Learn": E("Apprendre", "Aprender"),
    "Ear Training": E("Éducation auditive", "Treinamento auditivo"),
    "Games": E("Jeux", "Jogos"),
    "My Progress": E("Mes progrès", "Meu progresso"),
    "Curriculum": E("Programme d'apprentissage", "Currículo"),
    "Sight Reading": E("Lecture à vue", "Leitura à primeira vista"),
    "Rhythm Randomizer": E("Rythme aléatoire", "Ritmo aleatório"),
    "Rhythm Workout": E("Entraînement rythmique", "Treino rítmico"),
    "Rhythm Dictation": E("Dictée rythmique", "Ditado rítmico"),
    "Melody Dictation": E("Dictée mélodique", "Ditado melódico"),
    "Recorder Exercises": E("Exercices de flûte à bec", "Exercícios de flauta doce"),
    "Note Drills": E("Exercices de notes", "Exercícios de notas"),
    "Interval Training": E("Entraînement aux intervalles", "Treinamento de intervalos"),
    "Scale Gym": E("Gymnastique des gammes", "Academia de escalas"),
    "Key Signature Drills": E("Exercices d'armures de clé", "Exercícios de armadura de clave"),
    "Key Sig Drills": E("Exercices d'armures", "Exercícios de armadura"),
    "Forbidden Rhythm": E("Rythme interdit", "Ritmo proibido"),
    "Forbidden Melody": E("Mélodie interdite", "Melodia proibida"),
    "Create Assignment": E("Créer un devoir", "Criar tarefa"),
    "Assignment not found": E("Devoir introuvable", "Tarefa não encontrada"),
    "Check Answers": E("Vérifier les réponses", "Verificar respostas"),
    "Submit Assignment": E("Soumettre le devoir", "Enviar tarefa"),
    "Exit Assignment Mode": E("Quitter le mode devoir", "Sair do modo de tarefa"),
    "+ New Assignment": E("+ Nouveau devoir", "+ Nova tarefa"),
    "Student name for this report:": E("Nom de l'élève pour ce rapport :", "Nome do aluno para este relatório:"),
    "Export Report": E("Exporter le rapport", "Exportar relatório"),
    "Import Report": E("Importer le rapport", "Importar relatório"),
    "Clear All": E("Tout effacer", "Limpar tudo"),
    "Teacher Dashboard": E("Tableau de bord de l'enseignant", "Painel do professor"),
    "Starter Assignments": E("Devoirs de départ", "Tarefas iniciais"),
    "Choose Clef": E("Choisir la clé", "Escolher a clave"),
    "Select the clef for this assignment:": E("Sélectionnez la clé pour ce devoir :", "Selecione a clave para esta tarefa:"),
    "Download .mscx": E("Télécharger .mscx", "Baixar .mscx"),
    "Preview in Pauta": E("Aperçu dans Pauta", "Visualizar no Pauta"),
    "Diagnostic Assessment": E("Évaluation diagnostique", "Avaliação diagnóstica"),
    "▶ Start Assessment": E("▶ Démarrer l'évaluation", "▶ Iniciar avaliação"),
    "Assessment Complete": E("Évaluation terminée", "Avaliação concluída"),
    "Submit": E("Soumettre", "Enviar"),
    "Apply Profile": E("Appliquer le profil", "Aplicar perfil"),
    "Choose the instrument:": E("Choisissez l'instrument :", "Escolha o instrumento:"),
    "Unsaved Changes": E("Modifications non enregistrées", "Alterações não salvas"),
    "There are unsaved changes to your score.": E("Votre partition contient des modifications non enregistrées.", "Há alterações não salvas na sua partitura."),
    "Discard and continue?": E("Abandonner et continuer ?", "Descartar e continuar?"),
    "Restore autosaved score?": E("Restaurer la partition enregistrée automatiquement ?", "Restaurar a partitura salva automaticamente?"),
    "Score restored from autosave ✓": E("Partition restaurée de la sauvegarde automatique ✓", "Partitura restaurada do salvamento automático ✓"),
    "Could not restore autosave": E("Impossible de restaurer la sauvegarde automatique", "Não foi possível restaurar o salvamento automático"),
    "Title": E("Titre", "Título"),
    "Composer": E("Compositeur", "Compositor"),
    "Pickup": E("Appel", "Pickup"),
    "Set Pickup": E("Définir l'appel", "Definir pickup"),
    "Remove Pickup": E("Supprimer l'appel", "Remover pickup"),
    "First measure is a pickup": E("La première mesure est un appel", "O primeiro compasso é um pickup"),
    "Rhythm Worksheet": E("Feuille de rythme", "Folha de ritmo"),
    "Rhythm Reading": E("Lecture rythmique", "Leitura rítmica"),
    "Note Identification": E("Identification des notes", "Identificação de notas"),
    "Note Construction": E("Construction des notes", "Construção de notas"),
    "Note ID": E("Identification des notes", "Identificação de notas"),
    "Key Signatures": E("Armures de clé", "Armaduras de clave"),
    "Key Signature ID": E("Identification des armures", "Identificação de armaduras"),
    "Scale Gym": E("Gymnastique des gammes", "Academia de escalas"),
    "Choose how you want to share this score.": E("Choisissez comment partager cette partition.", "Escolha como deseja compartilhar esta partitura."),
    "Select an instrument first": E("Sélectionnez d'abord un instrument", "Selecione primeiro um instrumento"),
    "Select at least one instrument": E("Sélectionnez au moins un instrument", "Selecione pelo menos um instrumento"),
    "Select a note first": E("Sélectionnez d'abord une note", "Selecione primeiro uma nota"),
    "Select a note or measure first": E("Sélectionnez d'abord une note ou une mesure", "Selecione primeiro uma nota ou um compasso"),
    "Select all notes": E("Sélectionner toutes les notes", "Selecionar todas as notas"),
    "Select a note first, then tap Lyric": E("Sélectionnez une note, puis touchez Paroles", "Selecione uma nota e toque em Letra"),
    "Type answer…": E("Saisissez votre réponse…", "Digite sua resposta…"),
    "Type your answer first": E("Saisissez d'abord votre réponse", "Digite sua resposta primeiro"),

    // ── Settings / help copy ────────────────────────────────────────────────
    "Page Size": E("Format de page", "Tamanho da página"),
    "Orientation": E("Orientation", "Orientação"),
    "High Contrast": E("Contraste élevé", "Alto contraste"),
    "Theory Overlay": E("Superposition théorique", "Sobreposição de teoria"),
    "Rhythm Counting": E("Comptage rythmique", "Contagem rítmica"),
    "Measure Numbers": E("Numéros de mesure", "Números de compasso"),
    "Multi-Rests": E("Pauses multiples", "Pausas múltiplas"),
    "Continuous View": E("Vue continue", "Visualização contínua"),
    "Page size": E("Format de page", "Tamanho da página"),
    "Accuracy": E("Précision", "Precisão"),
    "Correct": E("Correct", "Correto"),
    "Incorrect": E("Incorrect", "Incorreto"),
    "Best Streak": E("Meilleure série", "Melhor sequência"),
    "Hits": E("Réussis", "Acertos"),
    "Extra taps": E("Frappes en trop", "Toques extras"),
    "Your answer": E("Votre réponse", "Sua resposta"),
    "Correct rhythm": E("Rythme correct", "Ritmo correto"),
    "Correct answer": E("Réponse correcte", "Resposta correta"),
    "Answer:": E("Réponse :", "Resposta:"),
    "Show answer": E("Montrer la réponse", "Mostrar resposta"),
    "Next phrase": E("Phrase suivante", "Próxima frase"),
    "Play the phrase": E("Écouter la phrase", "Ouvir a frase"),
    "Play my answer": E("Écouter ma réponse", "Ouvir minha resposta"),
    "Check": E("Vérifier", "Verificar"),
    "Clear": E("Effacer", "Limpar"),
    "Hint": E("Indice", "Dica"),
    "Give the first beat as a hint": E("Donner le premier temps comme indice", "Dar o primeiro tempo como dica"),
    "Session": E("Séance", "Sessão"),
    "phrases": E("phrases", "frases"),
    "beats correct": E("temps justes", "tempos certos"),
    "All correct!": E("Tout est juste !", "Tudo certo!"),
    "Place some tiles first.": E("Placez d'abord des tuiles.", "Coloque algumas peças primeiro."),
    "Listen, then place the rhythm on the beats.": E("Écoutez, puis placez le rythme sur les temps.", "Escute e coloque o ritmo nos tempos."),
    "Listen, then write what you heard.": E("Écoutez et écrivez ce que vous entendez.", "Escute e escreva o que ouviu."),
    "Tap a tile, then tap a beat.": E("Touchez une tuile, puis un temps.", "Toque numa peça e depois num tempo."),
    "Listening…": E("Écoute…", "Ouvindo…"),
    "Playing your answer…": E("Lecture de votre réponse…", "Tocando sua resposta…"),
    "Ready": E("Prêt", "Pronto"),
    "Stopped": E("Arrêté", "Parado"),
    "Continue": E("Continuer", "Continuar"),
    "New rhythm": E("Nouveau rythme", "Novo ritmo"),
    "Start": E("Démarrer", "Iniciar"),
    "Hear it": E("Écouter", "Ouvir"),
    "Echo": E("Écho", "Eco"),
    "Stop": E("Arrêter", "Parar"),
    "TAP": E("FRAPPER", "BATER"),
    "Time signature": E("Mesure", "Fórmula de compasso"),
    "Measures": E("Mesures", "Compassos"),
    "Note values": E("Valeurs des notes", "Valores das notas"),
    "Options": E("Options", "Opções"),
    "Counting": E("Comptage", "Contagem"),
    "Show counting": E("Afficher le comptage", "Mostrar contagem"),
    "Hide notation while echoing": E("Masquer la notation pendant l'écho", "Ocultar a notação durante o eco"),
    "More settings": E("Plus de réglages", "Mais configurações"),
    "Syllables": E("Syllabes", "Sílabas"),
    "Show syllables": E("Afficher les syllabes", "Mostrar sílabas"),
    "Say with": E("Dire avec", "Dizer com"),
    "Notation": E("Notation", "Notação"),
    "Show": E("Afficher", "Mostrar"),
    "Quarter notes only": E("Noires seulement", "Só semínimas"),
    "Quarters + a half": E("Noires + une blanche", "Semínimas + uma mínima"),
    "Quarter note": E("Noire", "Semínima"),
    "Dotted quarter": E("Noire pointée", "Semínima pontuada"),
    "Half note": E("Blanche", "Mínima"),
    "Eighth note": E("Croche", "Colcheia"),
    "Eighth rest": E("Demi-soupir", "Pausa de colcheia"),
    "Quarter rest": E("Soupir", "Pausa de semínima"),
    "The other rhythms are": E("Les autres rythmes sont", "Os outros ritmos são"),
    "Different": E("Différents", "Diferentes"),
    "Tricky: one beat off": E("Pièges : un temps change", "Difíceis: um tempo diferente"),
    "Tricky: one note off": E("Pièges : une note change", "Difíceis: uma nota diferente"),
    "The round comes": E("La ronde arrive", "A rodada aparece"),
    "Now and then": E("De temps en temps", "De vez em quando"),
    "Often": E("Souvent", "Com frequência"),
    "Length of each rhythm": E("Durée de chaque rythme", "Duração de cada ritmo"),
    "4 beats": E("4 temps", "4 tempos"),
    "8 beats": E("8 temps", "8 tempos"),
    "Pause after the round": E("Pause après la ronde", "Pausar após a rodada"),
    "When the round comes up, the screen says": E("Quand la ronde arrive, l'écran dit", "Quando a rodada aparece, a tela diz"),
    "Ask them to stop": E("Demandez d'arrêter", "Peça para parar"),
    "Just say it was the forbidden one": E("Dire que c'était l'interdit", "Só dizer que era o proibido"),
    "My own message": E("Mon message", "Minha mensagem"),
    "Your message": E("Votre message", "Sua mensagem"),
    "Show rhythm while it plays": E("Afficher le rythme pendant la lecture", "Mostrar o ritmo ao tocar"),
    "Show rhythm while echoing": E("Afficher le rythme pendant l'écho", "Mostrar o ritmo durante o eco"),
    "Learn the rhythm, then press Start.": E("Apprenez le rythme, puis appuyez sur Démarrer.", "Aprenda o ritmo e aperte Iniciar."),
    "Learn the melody, then press Start.": E("Apprenez la mélodie, puis appuyez sur Démarrer.", "Aprenda a melodia e aperte Iniciar."),
    "Don't echo this one!": E("Ne pas répéter celui-ci !", "Não faça eco deste!"),
    "Forbidden: “that was the one!”": E("Interdite : « c'était celle-là ! »", "Proibida: “essa era a que não devia!”"),
    "That was the forbidden one!": E("C'était l'interdit !", "Essa era a proibida!"),
    "That was the one to avoid!": E("C'était celle-là !", "Essa era a que não devia!"),
    "Careful — that was the forbidden one!": E("Attention — c'était l'interdit !", "Cuidado — essa era a proibida!"),
    "That one was the forbidden one!": E("Il ne fallait pas la chanter !", "Não devia ter cantado essa!"),
    "Your turn — echo!": E("À vous — écho !", "Sua vez — eco!"),
    "Perfect!": E("Parfait !", "Perfeito!"),
    "Good echo!": E("Bon écho !", "Bom eco!"),
    "Not quite": E("Presque", "Quase"),
    "Forbidden avoided!": E("Interdit évité !", "Proibido evitado!"),
    "Echoed": E("Échos réussis", "Ecos certos"),
    "Missed": E("Ratés", "Erros"),
    "Forbidden tapped": E("Interdit frappé", "Proibido batido"),
    "Forbidden avoided": E("Interdit évité", "Proibido evitado"),
    "Clef": E("Clé", "Clave"),
    "Range": E("Étendue", "Extensão"),
    "Rhythm": E("Rythme", "Ritmo"),
    "Notes in the poison": E("Notes dans le poison", "Notas no veneno"),

    // ── Education copy ──────────────────────────────────────────────────────
    "Build instant recognition of notes on the staff": E("Reconnaître instantanément les notes sur la portée", "Reconhecer notas no pentagrama instantaneamente"),
    "Build notes on the staff from their names": E("Placer les notes sur la portée à partir de leur nom", "Construir notas no pentagrama a partir dos nomes"),
    "Identify scales and their characteristics": E("Identifier les gammes et leurs caractéristiques", "Identificar escalas e suas características"),
    "Instantly recognize major and minor keys": E("Reconnaître instantanément les tonalités majeures et mineures", "Reconhecer instantaneamente as tonalidades maiores e menores"),
    "Recognize the distance between two notes": E("Reconnaître la distance entre deux notes", "Reconhecer a distância entre duas notas"),
    "Identify the starting note, then work out intervals": E("Identifier la note de départ, puis calculer les intervalles", "Identifique a nota inicial e depois calcule os intervalos"),
    "Listen for the characteristic sound of each interval": E("Écouter le son caractéristique de chaque intervalle", "Ouça o som característico de cada intervalo"),
    "Listen for the mood: major sounds bright, minor sounds dark": E("Écouter l'ambiance : le majeur est clair, le mineur est sombre", "Ouça o clima: o modo maior é claro, o menor é escuro"),
    "Identify scales and their characteristics": E("Identifier les gammes et leurs caractéristiques", "Identificar escalas e suas características"),
    "Scales are the DNA of music. You'll learn to recognize major, minor, and modal scales by ear.": E("Les gammes sont l'ADN de la musique. Vous apprendrez à reconnaître les gammes majeures, mineures et modales à l'oreille.", "As escalas são o DNA da música. Você aprenderá a reconhecer escalas maiores, menores e modais de ouvido."),
    "Rhythm is the heartbeat of music. You'll practice reading various note values and rests.": E("Le rythme est le battement de cœur de la musique. Vous vous exercerez à lire différentes valeurs et pauses.", "O ritmo é o coração da música. Você praticará a leitura de diferentes valores e pausas."),
    "Intervals are the building blocks of melody and harmony. You'll learn to identify them by sight and sound.": E("Les intervalles sont les éléments de base de la mélodie et de l'harmonie. Vous apprendrez à les identifier à la vue et à l'oreille.", "Os intervalos são a base da melodia e da harmonia. Você aprenderá a identificá-los visualmente e pelo som."),
    "Key signatures tell you which notes are sharp or flat throughout a piece. You'll build automatic recognition.": E("Les armures de clé indiquent les notes diésées ou bémolisées dans un morceau. Vous developperez une reconnaissance automatique.", "As armaduras de clave indicam quais notas são sustenidas ou bemoladas em uma peça. Você desenvolverá reconhecimento automático."),
    "Listen to a melody and write it down. This develops your musical memory and notation skills.": E("Écoutez une mélodie et notez-la. Cela développe votre mémoire musicale et vos compétences en notation.", "Ouça uma melodia e escreva-a. Isso desenvolve sua memória musical e suas habilidades de notação."),
    "Reverse of note identification: you'll place notes on the staff based on their names. Great for notation fluency.": E("Inverse de l'identification des notes : placez les notes sur la portée à partir de leur nom. Idéal pour la fluidité de la notation.", "O inverso da identificação de notas: coloque notas no pentagrama a partir dos nomes. Ótimo para a fluência da notação."),
    "You'll see random notes and name them as fast as you can. This builds the foundation for sight-reading.": E("Vous verrez des notes aléatoires et devrez les nommer aussi vite que possible. Cela pose les bases de la lecture à vue.", "Você verá notas aleatórias e deverá nomeá-las o mais rápido possível. Isso cria a base para a leitura à primeira vista."),
    "Work through structured rhythm exercises that build your understanding of note values and time signatures.": E("Progressez dans des exercices de rythme structurés qui renforcent votre compréhension des valeurs et des mesures.", "Avance em exercícios rítmicos estruturados que fortalecem sua compreensão dos valores e das fórmulas de compasso."),
    "Transcribe melodies by ear": E("Transcrire des mélodies à l'oreille", "Transcrever melodias de ouvido"),
    "Read and perform rhythmic patterns accurately": E("Lire et exécuter des rythmes avec précision", "Ler e executar padrões rítmicos com precisão"),
    "Master rhythmic accuracy and consistency": E("Maîtriser la précision et la régularité rythmiques", "Dominar a precisão e a consistência rítmica"),
    "Clap or tap the rhythm before writing it": E("Frappez ou tapez le rythme avant de l'écrire", "Bata palmas ou toque o ritmo antes de escrevê-lo"),
    "Count out loud as you work": E("Comptez à voix haute pendant le travail", "Conte em voz alta enquanto trabalha"),
    "Start slow, then gradually increase tempo": E("Commencez lentement, puis augmentez graduellement le tempo", "Comece devagar e aumente o andamento gradualmente"),
    "Focus on accuracy over speed": E("Privilégiez la précision à la vitesse", "Priorize a precisão em vez da velocidade"),
    "Listen for the overall shape first": E("Écoutez d'abord la forme globale", "Ouça primeiro a forma geral"),
    "Count lines and spaces from the bottom of the staff": E("Comptez les lignes et les espaces depuis le bas de la portée", "Conte as linhas e os espaços a partir da parte inferior do pentagrama"),
    "Remember the staff lines and spaces": E("Rappelez-vous les lignes et les espaces de la portée", "Lembre-se das linhas e dos espaços do pentagrama"),
    "Start with the clef to orient yourself": E("Commencez par la clé pour vous orienter", "Comece pela clave para se orientar"),
    "Last sharp up a half step.": E("Le dernier dièse est un demi-ton au-dessus.", "O último sustenido está um semitom acima."),
    "Flats: second-to-last flat is the key name": E("Bémols : l'avant-dernier bémol donne le nom de la tonalité", "Bemóis: o penúltimo bemol dá o nome da tonalidade"),
    "Second-to-last flat is the key name.": E("L'avant-dernier bémol donne le nom de la tonalité.", "O penúltimo bemol dá o nome da tonalidade."),
    "Subdivide: think \"1-and-2-and\" for eighth notes": E("Subdivisez : pensez « 1-et-2-et » pour les croches", "Subdivida: pense “1-e-2-e” para as colcheias"),
    "Tap your foot to feel the pulse": E("Tapez du pied pour sentir le pulsé", "Bata o pé para sentir o pulso"),
    "Use a metronome to stay on beat": E("Utilisez un métronome pour rester dans le temps", "Use um metrônomo para manter o tempo"),
    "Tap the button in sync with the metronome beat": E("Touchez le bouton en synchronisation avec le métronome", "Toque o botão em sincronia com o metrônomo"),
    "Take your time": E("Prenez votre temps", "Leve seu tempo"),
    "You got this!": E("Vous pouvez le faire !", "Você consegue!"),
    "Great effort!": E("Beaux efforts !", "Ótimo esforço!"),
    "Keep it up!": E("Continuez comme ça !", "Continue assim!"),
    "Nice work!": E("Beau travail !", "Bom trabalho!"),
    "Well done!": E("Bien joué !", "Muito bem!"),
    "Way to go!": E("Bravo !", "Mandou bem!"),
    "Nailed it!": E("Parfait !", "Acertou em cheio!"),
    "Excellent work. You've got this!": E("Excellent travail. Vous pouvez le faire !", "Excelente trabajo. Você consegue!"),
    "Warming Up!": E("Échauffement !", "Aquecendo!"),
    "Almost There!": E("Presque là !", "Quase lá!"),
    "Halfway There!": E("À mi-chemin !", "Metade do caminho!"),
    "Solid Progress!": E("Progrès solides !", "Progresso sólido!"),
    "Building Mastery!": E("Vers la maîtrise !", "Construindo maestria!"),
    "Mastery Zone!": E("Zone de maîtrise !", "Zona de maestria!"),
    "Good foundation! Ready for more.": E("Bonne base ! Prêt pour la suite.", "Boa base! Pronto para mais."),
    "Great consistency. Keep going!": E("Belle régularité. Continuez !", "Ótima consistência. Continue!"),
    "Strong skills! Challenge yourself.": E("Belles compétences ! Lancez-vous un défi.", "Habilidades fortes! Desafie-se."),
    "This skill is becoming automatic.": E("Cette compétence devient automatique.", "Essa habilidade está se tornando automática."),
    "You're approaching mastery.": E("Vous approchez de la maîtrise.", "Você está perto da maestria."),
    "You're getting the hang of it.": E("Vous prenez le coup de main.", "Você está pegando o jeito."),
    "You're improving!": E("Vous progressez !", "Você está melhorando!"),
    "Your accuracy is improving.": E("Votre précision s'améliore.", "Sua precisão está melhorando."),
    "Keep practicing!": E("Continuez à pratiquer !", "Continue praticando!"),
    "Keep practicing with the basics!": E("Continuez à pratiquer les bases !", "Continue praticando o básico!"),
    "Maintaining level": E("Niveau maintenu", "Nível mantido"),
    "Upgrading difficulty": E("Difficulté accrue", "Aumentando a dificuldade"),
    "Reviewing at easier level": E("Révision à un niveau plus facile", "Revisando em um nível mais fácil"),
    "Need more data": E("Besoin de plus de données", "Precisa de mais dados"),
    "Grade 1: Rhythm Basics": E("Niveau 1 : Bases du rythme", "Nível 1: Noções de ritmo"),
    "Advanced Scales": E("Gammes avancées", "Escala avançada"),
    "Major 2nd": E("Seconde majeure", "Segunda maior"),
    "Major 3rd": E("Tierce majeure", "Terceira maior"),
    "Major 6th": E("Sixte majeure", "Sexta maior"),
    "Major 7th": E("Septième majeure", "Sétima maior"),
    "Minor 2nd": E("Seconde mineure", "Segunda menor"),
    "Minor 3rd": E("Tierce mineure", "Terceira menor"),
    "Minor 6th": E("Sixte mineure", "Sexta menor"),
    "Minor 7th": E("Septième mineure", "Sétima menor"),
    "Perfect 4th": E("Quarte juste", "Quarta justa"),
    "Perfect 5th": E("Quinte juste", "Quinta justa"),
    "Major Scale": E("Gamme majeure", "Escala maior"),
    "Natural Minor Scale": E("Gamme mineure naturelle", "Escala menor natural"),
    "Harmonic Minor Scale": E("Gamme mineure harmonique", "Escala menor harmônica"),
    "Melodic Minor Scale": E("Gamme mineure mélodique", "Escala menor melódica"),
    "Major Arpeggio": E("Arpège majeur", "Arpejo maior"),
    "Minor Arpeggio": E("Arpège mineur", "Arpejo menor"),
    "Natural Minor": E("Mineur naturel", "Menor natural"),
    "Harmonic Minor": E("Mineur harmonique", "Menor harmônico"),
    "Melodic Minor": E("Mineur mélodique", "Menor melódico"),
    "Major Pentatonic": E("Pentatonique majeure", "Pentatônica maior"),
    "Minor Pentatonic": E("Pentatonique mineure", "Pentatônica menor"),
    "Pentatonic Scales": E("Gammes pentatoniques", "Escalas pentatônicas"),
    "Whole Tone": E("Gamme par tons", "Escala de tons inteiros"),
    "Major Modes": E("Modes majeurs", "Modos maiores"),
    "Minor Modes & Exotic": E("Modes mineurs et exotiques", "Modos menores e exóticos"),
    "Minor Variations": E("Variantes mineures", "Variações menores"),
    "Major, minor, modes, blues": E("Majeur, mineur, modes, blues", "Maior, menor, modos, blues"),
    "All 15 keys": E("Les 15 tonalités", "Todas as 15 tonalidades"),
    "4-8 note melodies": E("Mélodies de 4 à 8 notes", "Melodias de 4 a 8 notas"),
    "8 measures, 35% notes": E("8 mesures, 35 % de notes", "8 compassos, 35% de notas"),
    "8 measures, 50% notes": E("8 mesures, 50 % de notes", "8 compassos, 50% de notas"),
    "8 measures, 75% notes": E("8 mesures, 75 % de notes", "8 compassos, 75% de notas"),
    "1 stave": E("1 portée", "1 pentagrama"),
    "Snare Drum": E("Caisse claire", "Caixa"),
    "Soprano Recorder": E("Flûte à bec soprano", "Flauta doce soprano"),
    "Hot Cross Buns": E("Hot Cross Buns", "Hot Cross Buns"),
    "All 15 keys": E("Les 15 tonalités", "Todas as 15 tonalidades"),
    "No exercises generated": E("Aucun exercice généré", "Nenhum exercício gerado"),
    "No exercises to review": E("Aucun exercice à réviser", "Nenhum exercício para revisar"),
    "No exercise results yet. Complete an exercise first!": E("Aucun résultat d'exercice. Terminez d'abord un exercice !", "Nenhum resultado de exercício. Conclua um exercício primeiro!"),
    "Delete all your exercise results?": E("Supprimer tous vos résultats d'exercices ?", "Excluir todos os seus resultados de exercícios?"),
    "Delete all imported student reports?": E("Supprimer tous les rapports d'élèves importés ?", "Excluir todos os relatórios de alunos importados?"),
    "Results cleared": E("Résultats effacés", "Resultados limpos"),
    "Imported data cleared": E("Données importées effacées", "Dados importados limpos"),
    "Export": E("Exporter", "Exportar"),
    "Import cancelled": E("Importation annulée", "Importação cancelada"),
    "Invalid report format": E("Format de rapport invalide", "Formato de relatório inválido"),
    "Report exported": E("Rapport exporté", "Relatório exportado"),
    "Finish your current exercise first": E("Terminez d'abord l'exercice en cours", "Termine o exercício atual primeiro"),
    "Finish your exercise first, then come back!": E("Terminez votre exercice d'abord, puis revenez !", "Termine seu exercício primeiro e volte depois!"),
    "Grade not yet unlocked": E("Niveau pas encore débloqué", "Nível ainda não desbloqueado"),
    "Recommended level:": E("Niveau recommandé :", "Nível recomendado:"),
    "Open Score": E("Ouvrir une partition", "Abrir partitura"),
    "Select a note and tap Lyric in the palette, or use the Lyrics panel.": E("Sélectionnez une note et touchez Paroles dans la palette, ou utilisez le panneau Paroles.", "Selecione uma nota e toque em Letra na paleta, ou use o painel Letra."),
    "Lyrics go on notes, not rests": E("Les paroles vont sur les notes, pas sur les pauses", "A letra vai nas notas, não nas pausas"),
    "Chord symbols go on notes, not rests": E("Les symboles d'accord vont sur les notes, pas sur les pauses", "Símbolos de acorde vão nas notas, não nas pausas"),
    "No lyric entered": E("Aucune parole saisie", "Nenhuma letra digitada"),
    "No lyric being edited": E("Aucune parole en cours de modification", "Nenhuma letra sendo editada"),
    "No chord symbol entered": E("Aucun symbole d'accord saisi", "Nenhum símbolo de acorde digitado"),
    "Lyric saved": E("Paroles enregistrées", "Letra salva"),
    "Lyric removed": E("Paroles supprimées", "Letra removida"),
    "Lyric correct": E("Paroles correctes", "Letra correta"),
    "Chord saved": E("Accord enregistré", "Acorde salvo"),
    "Chord symbol removed": E("Symbole d'accord supprimé", "Símbolo de acorde removido"),
    "Chord symbol correct": E("Symbole d'accord correct", "Símbolo de acorde correto"),
    "Chord symbol wrong": E("Symbole d'accord incorrect", "Símbolo de acorde incorreto"),
    "Text removed": E("Texte supprimé", "Texto removido"),
    "Rehearsal mark removed": E("Repère supprimé", "Marca removida"),
    "Duration correct": E("Durée correcte", "Duração correta"),
    "Duration wrong": E("Durée incorrecte", "Duração incorreta"),
    "Pitch correct": E("Hauteur correcte", "Altura correta"),
    "Right note, wrong octave": E("Bonne note, mauvaise octave", "Nota certa, oitava errada"),
    "No pitch entered": E("Aucune hauteur saisie", "Nenhuma altura digitada"),
    "No note to evaluate": E("Aucune note à évaluer", "Nenhuma nota para avaliar"),
    "No notes generated — check range": E("Aucune note générée — vérifiez l'étendue", "Nenhuma nota gerada — verifique a extensão"),
    "No microphone": E("Aucun microphone", "Nenhum microfone"),
    "Playing melody…": E("Lecture de la mélodie…", "Tocando a melodia…"),
    "Nothing to export": E("Rien à exporter", "Nada para exportar"),
    "Saved .mscx": E(".mscx enregistré", ".mscx salvo"),
    "Saved .mscz": E(".mscz enregistré", ".mscz salvo"),
    "Saved for Preludio": E("Enregistré pour Preludio", "Salvo para Preludio"),
    "Title updated": E("Titre mis à jour", "Título atualizado"),
    "Chord saved": E("Accord enregistré", "Acorde salvo"),
    "Composition mode exited": E("Mode composition quitté", "Modo de composição encerrado"),
    "Exited assignment mode": E("Mode devoir quitté", "Modo de tarefa encerrado"),
    "No part selected — appends below the score.": E("Aucune partie sélectionnée — ajout sous la partition.", "Nenhuma parte selecionada — adiciona abaixo da partitura."),
    "Appends below the score.": E("Ajoute sous la partition.", "Adiciona abaixo da partitura."),
    "Cannot remove the last part": E("Impossible de supprimer la dernière partie", "Não é possível remover a última parte"),
    "Invalid measure range": E("Plage de mesures invalide", "Intervalo de compassos inválido"),
    "Pickup must be shorter than the time signature": E("L'appel doit être plus court que la mesure", "O pickup deve ser mais curto que o compasso"),
    "Pickup removed": E("Appel supprimé", "Pickup removido"),
    "Score menu → Transpose, then choose the interval.": E("Menu Partition → Transposer, puis choisissez l'intervalle.", "Menu Partitura → Transpor e escolha o intervalo."),
    "Press Space or tap the ▶ button in the transport bar.": E("Appuyez sur Espace ou touchez le bouton ▶ de la barre de lecture.", "Pressione Espaço ou toque no botão ▶ na barra de transporte."),
    "Tap the Practice button in the transport bar. Play each highlighted note on your MIDI keyboard or microphone.": E("Touchez le bouton Pratique dans la barre de lecture. Jouez chaque note surlignée sur votre clavier MIDI ou votre microphone.", "Toque no botão Prática na barra de transporte. Toque cada nota destacada no seu teclado MIDI ou microfone."),
    "Tap on the staff to place your note!": E("Touchez la portée pour placer votre note !", "Toque no pentagrama para colocar sua nota!"),
    "Tap the note on screen first to select it": E("Touchez d'abord la note à l'écran pour la sélectionner", "Toque primeiro na nota na tela para selecioná-la"),
    "Tap note durations & click staff to add notes. 𝄽 to exit.": E("Touchez les durées et cliquez sur la portée pour ajouter des notes. 𝄽 pour quitter.", "Toque nas durações e clique no pentagrama para adicionar notas. 𝄽 para sair."),
    "Tap a scale degree, then click staff to place notes. ✕ to exit.": E("Touchez un degré de gamme, puis cliquez sur la portée pour placer des notes. ✕ pour quitter.", "Toque um grau da escala e clique no pentagrama para colocar notas. ✕ para sair."),
    "✕ Exit": E("✕ Quitter", "✕ Sair"),
    "Exit": E("Quitter", "Sair"),
    "+ Note": E("+ Note", "+ Nota"),
    "Read the rhythm and mark each beat in the grid below.": E("Lisez le rythme et marquez chaque temps dans la grille ci-dessous.", "Leia o ritmo e marque cada tempo na grade abaixo."),
    "Read the rhythm, then tap along with the beat.": E("Lisez le rythme, puis tapez en suivant le temps.", "Leia o ritmo e toque junto com o tempo."),
    "Clap or tap the rhythm you see, then compare with playback.": E("Frappez ou tapez le rythme affiché, puis comparez avec la lecture.", "Bata palmas ou toque o ritmo visto e compare com a reprodução."),
    "Tap or clap the rhythm you see, then compare with playback.": E("Touchez ou frappez le rythme affiché, puis comparez avec la lecture.", "Toque ou bata palmas o ritmo visto e compare com a reprodução."),
    "Compare your taps to the rhythm.": E("Comparez vos frappes au rythme.", "Compare seus toques com o ritmo."),
    "Listen to the rhythm, then clap it back.": E("Écoutez le rythme, puis rejouez-le.", "Ouça o ritmo e repita-o."),
    "Score file": E("Fichier de partition", "Arquivo de partitura"),
    "Template not found": E("Modèle introuvable", "Modelo não encontrado"),
    "Could not read file:": E("Impossible de lire le fichier :", "Não foi possível ler o arquivo:"),
    "Error:": E("Erreur :", "Erro:"),
    "Parse error:": E("Erreur d'analyse :", "Erro de análise:"),
    "Notation engine error:": E("Erreur du moteur de notation :", "Erro do motor de notação:"),
    "Melody render failed:": E("Échec du rendu de la mélodie :", "Falha ao renderizar a melodia:"),
    "Rhythm render failed:": E("Échec du rendu du rythme :", "Falha ao renderizar o ritmo:"),
    "Could not load required libraries.": E("Impossible de charger les bibliothèques requises.", "Não foi possível carregar as bibliotecas necessárias."),
    "Please check your internet connection and reload the page.": E("Vérifiez votre connexion Internet et rechargez la page.", "Verifique sua conexão com a internet e recarregue a página."),
    "Could not load VexFlow (notation engine).": E("Impossible de charger VexFlow (moteur de notation).", "Não foi possível carregar o VexFlow (motor de notação)."),
    "Please check your internet connection and tap Retry.": E("Vérifiez votre connexion Internet et touchez Réessayer.", "Verifique sua conexão com a internet e toque em Tentar novamente."),
    "Retry": E("Réessayer", "Tentar novamente"),
    "Reload Pauta": E("Recharger Pauta", "Recarregar o Pauta"),
    "Tip: Add to Home Screen for the full app experience": E("Astuce : ajoutez à l'écran d'accueil pour profiter pleinement de l'application", "Dica: adicione à tela inicial para a experiência completa do aplicativo"),
    "e.g. A, B, 1, Coda": E("p. ex. A, B, 1, Coda", "ex.: A, B, 1, Coda"),
    "e.g. Am7": E("p. ex. Am7", "ex.: Am7"),

    // ── Help, file menu and remaining exercise copy ───────────────────────
    "Move selection by measure": E("Déplacer la sélection par mesure", "Mover a seleção por compasso"),
    "Delete the selected note": E("Supprimer la note sélectionnée", "Excluir a nota selecionada"),
    "Select the note (tap it on the score), then tap a different note name in the palette.": E("Sélectionnez la note (touchez-la sur la partition), puis touchez un autre nom de note dans la palette.", "Selecione a nota (toque nela na partitura) e toque em outro nome de nota na paleta."),
    "Select the first note, tap Tie or Slur in the Lines panel, then select the end note.": E("Sélectionnez la première note, touchez Liaison ou Phrasé dans le panneau Lignes, puis sélectionnez la dernière note.", "Selecione a primeira nota, toque em Ligadura ou Ligação no painel Linhas e selecione a última nota."),
    "How do I add a rest?": E("Comment ajouter un soupir ?", "Como adicionar uma pausa?"),
    "How do I play back the score?": E("Comment lire la partition ?", "Como reproduzir a partitura?"),
    "How do I add a tie or slur?": E("Comment ajouter une liaison ou un phrasé ?", "Como adicionar uma ligadura ou ligação?"),
    "How do I transpose?": E("Comment transposer ?", "Como transpor?"),
    "How do I add lyrics?": E("Comment ajouter des paroles ?", "Como adicionar letra?"),
    "How do I use Practice Mode?": E("Comment utiliser le mode pratique ?", "Como usar o modo de prática?"),
    "How do assignments work?": E("Comment fonctionnent les devoirs ?", "Como funcionam as tarefas?"),
    "How do I export to PDF?": E("Comment exporter en PDF ?", "Como exportar para PDF?"),
    "Save as MuseScore (.mscz)": E("Enregistrer comme MuseScore (.mscz)", "Salvar como MuseScore (.mscz)"),
    "Save as MusicXML (.mscx)": E("Enregistrer comme MusicXML (.mscx)", "Salvar como MusicXML (.mscx)"),
    "Export for Preludio (.musicxml)": E("Exporter pour Preludio (.musicxml)", "Exportar para Preludio (.musicxml)"),
    "A score needs at least one part": E("Une partition doit contenir au moins une partie", "Uma partitura precisa de pelo menos uma parte"),
    "No score file found inside archive": E("Aucun fichier de partition dans l'archive", "Nenhum arquivo de partitura dentro do arquivo"),
    "Error creating score:": E("Erreur lors de la création de la partition :", "Erro ao criar a partitura:"),
    "Failed to save rhythm workout settings:": E("Échec de l'enregistrement des réglages d'entraînement rythmique :", "Falha ao salvar as configurações do treino rítmico:"),
    "Exercise not found": E("Exercice introuvable", "Exercício não encontrado"),
    "Record it": E("Enregistrer", "Gravar"),
    "Previewing:": E("Aperçu :", "Visualizando:"),
    "Up a tone": E("Un ton au-dessus", "Um tom acima"),
    "Down a tone": E("Un ton au-dessous", "Um tom abaixo"),
    "Up a 5th": E("Une quinte au-dessus", "Uma quinta acima"),
    "Down a 5th": E("Une quinte au-dessous", "Uma quinta abaixo"),
    "Up an octave": E("Une octave au-dessus", "Uma oitava acima"),
    "Down an octave": E("Une octave au-dessous", "Uma oitava abaixo"),
    "Major Scale (1 octave)": E("Gamme majeure (1 octave)", "Escala maior (1 oitava)"),
    "Melodic Minor (asc)": E("Mineur mélodique (montant)", "Menor melódico (ascendente)"),
    "Scale ID by Ear (12 types)": E("Identification des gammes à l'oreille (12 types)", "Identificação de escalas de ouvido (12 tipos)"),
    "Rhythm Dictation (Beginner)": E("Dictée rythmique (débutant)", "Ditado rítmico (iniciante)"),
    "Rhythm Dictation (Intermed.)": E("Dictée rythmique (intermédiaire)", "Ditado rítmico (intermediário)"),
    "Rhythm Dictation (Advanced)": E("Dictée rythmique (avancé)", "Ditado rítmico (avançado)"),
    "Melody Dictation Template": E("Modèle de dictée mélodique", "Modelo de ditado melódico"),
    "C major": E("Do majeur", "Dó maior"),
    "G major": E("Sol majeur", "Sol maior"),
    "D major": E("Ré majeur", "Ré maior"),
    "A major": E("La majeur", "Lá maior"),
    "F major": E("Fa majeur", "Fá maior"),
    "Bb major": E("Si bémol majeur", "Si bemol maior"),
    "Eb major": E("Mi bémol majeur", "Mi bemol maior"),
    "C min": E("Do mineur", "Dó menor"),
    "G min": E("Sol mineur", "Sol menor"),
    "D min": E("Ré mineur", "Ré menor"),
    "A min": E("La mineur", "Lá menor"),
    "E min": E("Mi mineur", "Mi menor"),
    "F min": E("Fa mineur", "Fá menor"),
    "B min": E("Si mineur", "Si menor"),
    "Bb min": E("Si bémol mineur", "Si bemol menor"),
    "Eb min": E("Mi bémol mineur", "Mi bemol menor"),
    "Ab min": E("La bémol mineur", "Lá bemol menor"),
    "Count lines and spaces from the bottom of the staff.": E("Comptez les lignes et les espaces depuis le bas de la portée.", "Conte as linhas e os espaços a partir da parte inferior do pentagrama."),
    "Click on the correct line or space on the staff.": E("Cliquez sur la ligne ou l'espace correct sur la portée.", "Clique na linha ou espaço correto no pentagrama."),
    "Count the half steps between the two notes.": E("Comptez les demi-tons entre les deux notes.", "Conte os semitons entre as duas notas."),
    "Find the major key (last sharp up a half step), then go down a minor third (3 half-steps).": E("Trouvez la tonalité majeure (dernier dièse plus un demi-ton), puis descendez d'une tierce mineure (3 demi-tons).", "Encontre a tonalidade maior (último sustenido mais um semitom) e desça uma terça menor (3 semitons)."),
    "Find the major key (second-to-last flat), then go down a minor third (3 half-steps).": E("Trouvez la tonalité majeure (avant-dernier bémol), puis descendez d'une tierce mineure (3 demi-tons).", "Encontre a tonalidade maior (penúltimo bemol) e desça uma terça menor (3 semitons)."),
    "Sharps: last sharp is the leading tone (go up a half step)": E("Dièses : le dernier dièse est la note sensible (un demi-ton au-dessus)", "Sustenidos: o último sustenido é a nota sensível (um semitom acima)"),
    "Use landmarks: E-G-B (lines) and F-A-C-E (spaces) in treble clef": E("Utilisez des repères : M-S-S (lignes) et F-A-C-E (espaces) en clé de sol", "Use pontos de referência: E-G-B (linhas) e F-A-C-E (espaços) na clave de sol"),
    "Analyze and notate rhythmic patterns": E("Analyser et noter des motifs rythmiques", "Analisar e anotar padrões rítmicos"),
    "Identify the tonic (home note) first": E("Identifiez d'abord la tonique (note de base)", "Identifique primeiro a tônica (nota base)"),
    "Improve your musical skills": E("Améliorez vos compétences musicales", "Melhore suas habilidades musicais"),
    "A focused practice session.": E("Une séance de pratique ciblée.", "Uma sessão de prática focada."),
    "A focused practice session with customizable rhythm patterns. Great for building solid timing.": E("Une séance de pratique ciblée avec des rythmes personnalisables. Idéal pour acquérir une bonne régularité.", "Uma sessão de prática focada com padrões rítmicos personalizáveis. Ótimo para criar precisão rítmica."),
    "Name this interval": E("Nommez cet intervalle", "Nome este intervalo"),
    "Name this major key": E("Nommez cette tonalité majeure", "Nome esta tonalidade maior"),
    "Name this minor key": E("Nommez cette tonalité mineure", "Nome esta tonalidade menor"),
    "Name this scale": E("Nommez cette gamme", "Nome esta escala"),
    "Listen to the scale, then name it!": E("Écoutez la gamme, puis nommez-la !", "Ouça a escala e diga seu nome!"),
    "Write down the notes you heard — tap the palette or play your instrument!": E("Notez les sons entendus — touchez la palette ou jouez de votre instrument !", "Escreva as notas que ouviu — toque na paleta ou toque seu instrumento!"),
    "No more plays — try again from the start!": E("Plus d'écoutes — recommencez depuis le début !", "Sem mais reproduções — comece de novo!"),
    "st": E("demi-tons", "st"),
    "ON": E("ACTIVÉ", "LIGADO"),
    "OFF": E("DÉSACTIVÉ", "DESLIGADO"),
    "measure": E("mesure", "compasso"),
  };

  // Phrases with interpolated values. Capture groups are translated recursively.
  const PATTERNS = [
    [/^From measure (\d+) onward$/, (n) => E(`À partir de la mesure ${n}`, `A partir do compasso ${n}`)],
    [/^Time signature (\d) (\d)$/, (a, b) => E(`Mesure ${a}/${b}`, `Fórmula de compasso ${a} ${b}`)],
    [/^Delete Measure (\d+)$/, (n) => E(`Supprimer la mesure ${n}`, `Excluir o compasso ${n}`)],
    [/^Loop Start.*Measure (\d+)$/, (n) => E(`Début de boucle : mesure ${n}`, `Início do loop: compasso ${n}`)],
    [/^Loop End.*Measure (\d+)$/, (n) => E(`Fin de boucle : mesure ${n}`, `Fim do loop: compasso ${n}`)],
    [/^Pickup (\d+)\/(\d+) set$/, (a, b) => E(`Appel ${a}/${b} défini`, `Pickup ${a}/${b} definido`)],
    [/^Generated: (.+)$/, (s) => E(`Généré : ${t(s)}`, `Gerado: ${t(s)}`)],
    [/^Generating: (.+)$/, (s) => E(`Génération : ${t(s)}`, `Gerando: ${t(s)}`)],
    [/^Downloaded: (.+)$/, (s) => E(`Téléchargé : ${s}`, `Baixado: ${s}`)],
    [/^Loaded: (.+)$/, (s) => E(`Chargé : ${s}`, `Carregado: ${s}`)],
    [/^Could not read file: (.+)$/, (s) => E(`Impossible de lire le fichier : ${s}`, `Não foi possível ler o arquivo: ${s}`)],
    [/^Error: (.+)$/, (s) => E(`Erreur : ${s}`, `Erro: ${s}`)],
    [/^Parse error: (.+)$/, (s) => E(`Erreur d'analyse : ${s}`, `Erro de análise: ${s}`)],
    [/^Notation engine error: (.+)$/, (s) => E(`Erreur du moteur de notation : ${s}`, `Erro do motor de notação: ${s}`)],
    [/^Not quite — answer: (.+)$/, (s) => E(`Presque — réponse : ${t(s)}`, `Quase — resposta: ${t(s)}`)],
    [/^Apply (.+) Profile$/, (s) => E(`Appliquer le profil ${t(s)}`, `Aplicar perfil ${t(s)}`)],
    [/^Check Answers — (.+)$/, (s) => E(`Vérifier les réponses — ${s}`, `Verificar respostas — ${s}`)],
    [/^Recommended level: (.+)$/, (s) => E(`Niveau recommandé : ${t(s)}`, `Nível recomendado: ${t(s)}`)],
    [/^Q (\d+)\/(\d+)$/, (a, b) => E(`Q ${a}/${b}`, `Q ${a}/${b}`)],
    [/^Page Size: (.+)$/, (s) => E(`Format de page : ${s}`, `Tamanho da página: ${s}`)],
    [/^Orientation: (.+)$/, (s) => E(`Orientation : ${s}`, `Orientação: ${s}`)],
    [/^(\d+) measures · (\d+) notes · selected$/, (a, b) => E(`${a} mesures · ${b} notes · sélection`, `${a} compassos · ${b} notas · seleção`)],
  ];

  let locale = 'en-CA';

  function normalize(s) {
    return String(s).replace(/\s+/g, ' ').trim();
  }

  /** Translate one source string. Idempotent: translations are never keys. */
  function t(source) {
    if (locale === 'en-CA') return source;
    const s = normalize(source);
    if (!D[s]) {
      // Patterns / composite strings.
      for (const [re, fn] of PATTERNS) {
        const m = s.match(re);
        if (m) {
          const pair = fn(...m.slice(1));
          return pair[IDX[locale]];
        }
      }
      if (s.includes(' · ')) return s.split(' · ').map(t).join(' · ');
      if (s.includes(' — ')) return s.split(' — ').map(t).join(' — ');
      if (s.includes(': ')) {
        const i = s.indexOf(': ');
        const prefix = t(s.slice(0, i));
        if (prefix !== s.slice(0, i)) return prefix + ': ' + s.slice(i + 2);
      }
      const symbol = s.match(/^([✓○✕▶+−]\s*)(.+)$/);
      if (symbol && t(symbol[2]) !== symbol[2]) return symbol[1] + t(symbol[2]);
      return source;
    }
    return D[s][IDX[locale]];
  }

  function setDocumentLang() {
    try { document.documentElement.setAttribute('lang', locale); } catch (e) {}
  }

  function isIgnored(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.hasAttribute('translate') && el.getAttribute('translate') === 'no') return true;
    const tag = (el.tagName || '').toLowerCase();
    return tag === 'svg' || tag === 'script' || tag === 'style' || tag === 'code' || tag === 'pre';
  }

  // Remember the English source of every node/attribute we touch. Without
  // this, switching fr-CA → pt-BR (or back to English) would have no source
  // text to translate from: the DOM would already hold a translation.
  const TEXT_SRC = new WeakMap();
  const trackedText = new Set();
  const ATTR_SRC = new WeakMap();
  const trackedAttrs = new Set();

  function translateTextNode(node) {
    if (!node || node.nodeType !== 3) return;
    if (!node.nodeValue || !/[a-zA-Z]/.test(node.nodeValue)) return;
    if (isIgnored(node.parentElement)) return;
    let src = TEXT_SRC.get(node);
    if (src === undefined) { src = node.nodeValue; TEXT_SRC.set(node, src); trackedText.add(node); }
    const next = t(src);
    if (next !== node.nodeValue) node.nodeValue = next;
  }

  const ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];

  function translateAttributes(el, only) {
    if (!el || el.nodeType !== 1 || isIgnored(el)) return;
    for (const a of (only ? [only] : ATTRS)) {
      const v = el.getAttribute(a);
      if (!v || !/[a-zA-Z]/.test(v)) continue;
      let sources = ATTR_SRC.get(el);
      if (!sources) { sources = new Map(); ATTR_SRC.set(el, sources); }
      let src = sources.get(a);
      if (src === undefined) { src = v; sources.set(a, src); trackedAttrs.add({ el, a }); }
      const next = t(src);
      if (next !== v) el.setAttribute(a, next);
    }
  }

  /** Put every translated node/attribute back to its English source. */
  function restoreEnglish() {
    for (const node of trackedText) {
      if (!node.parentNode) { trackedText.delete(node); TEXT_SRC.delete(node); continue; }
      const src = TEXT_SRC.get(node);
      if (src !== undefined && node.nodeValue !== src) node.nodeValue = src;
    }
    for (const entry of trackedAttrs) {
      const { el, a } = entry;
      if (!el.parentNode) { trackedAttrs.delete(entry); ATTR_SRC.get(el)?.delete(a); continue; }
      const sources = ATTR_SRC.get(el);
      const src = sources && sources.get(a);
      if (src !== undefined && el.getAttribute(a) !== src) el.setAttribute(a, src);
    }
  }

  function apply(root) {
    if (!root || locale === 'en-CA') return;
    if (root.nodeType === 3) { translateTextNode(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    translateAttributes(root);
    if (typeof document.createTreeWalker !== 'function') return;
    // 0x4 = SHOW_TEXT, 0x1 = SHOW_ELEMENT (avoid a NodeFilter global in tests).
    const walker = document.createTreeWalker(root, 0x4 | 0x1, null);
    let n;
    while ((n = walker.nextNode())) {
      if (n.nodeType === 3) translateTextNode(n);
      else if (n.nodeType === 1) translateAttributes(n);
    }
  }

  let observer = null;
  function installObserver() {
    if (observer || typeof MutationObserver === 'undefined' || !document.body) return;
    observer = new MutationObserver(records => {
      if (locale === 'en-CA') return;
      for (const r of records) {
        if (r.type === 'childList') {
          r.addedNodes.forEach(n => apply(n));
          if (r.target && r.target.nodeType === 1) translateAttributes(r.target);
        } else if (r.type === 'attributes') {
          if (ATTRS.indexOf(r.attributeName) !== -1) translateAttributes(r.target);
        } else if (r.type === 'characterData') {
          translateTextNode(r.target);
        }
      }
    });
    observer.observe(document.body, {
      subtree: true, childList: true, characterData: true,
      attributes: true, attributeFilter: ATTRS,
    });
  }

  function currentLocale() {
    let full = null, short = null;
    try { full = LS.getItem(LOCALE_KEY); short = LS.getItem(LANG_KEY); } catch (e) {}
    if (LOCALES.indexOf(full) !== -1) return full;
    if (BY_SHORT[full]) return BY_SHORT[full];
    if (LOCALES.indexOf(short) !== -1) return short;
    if (BY_SHORT[short]) return BY_SHORT[short];
    let detected = '';
    try { detected = (navigator.language || '').toLowerCase(); } catch (e) {}
    if (detected.indexOf('fr') === 0) return 'fr-CA';
    if (detected.indexOf('pt') === 0) return 'pt-BR';
    return 'en-CA';
  }

  /** Change language, persist it, and re-translate the whole document. */
  function set(next) {
    if (LOCALES.indexOf(next) === -1) next = 'en-CA';
    locale = next;
    try {
      LS.setItem(LOCALE_KEY, next);
      // Rhythm games read this key too; they normalise full tags to en/pt/fr.
      LS.setItem(LANG_KEY, next);
    } catch (e) {}
    setDocumentLang();
    if (next === 'en-CA') restoreEnglish();
    else apply(document.documentElement);
    try {
      document.dispatchEvent(new CustomEvent('pauta:languagechange', { detail: { locale: next } }));
    } catch (e) {}
    const sel = document.getElementById('lang-select');
    if (sel) sel.value = next;
  }

  /** Align with the rhythm-game language chips, which store short codes. */
  function setShort(short) {
    set(BY_SHORT[short] || 'en-CA');
  }

  function init() {
    locale = currentLocale();
    setDocumentLang();
    apply(document.documentElement);
    installObserver();
    const sel = document.getElementById('lang-select');
    if (sel) {
      sel.value = locale;
      sel.addEventListener('change', () => set(sel.value));
    }
  }

  return { init, set, setShort, t, apply, currentLocale,
    get locale() { return locale; },
    LOCALES, BY_SHORT };
})();

I18N.init();
