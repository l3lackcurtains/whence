use std::path::{Path, PathBuf};
use std::process::ExitCode;

use anyhow::{Context, Result, bail};
use clap::{Parser, Subcommand};
use whence_core::sign::sign_article;
use whence_core::{ArticleSpec, TrustConfig, TrustState, verify_article_with, verify_with};

/// Verify signed content provenance on media and text.
///
/// Exit codes for the verify commands: 0 verified (trusted or not; see the report), 10 unsigned,
/// 11 invalid, 12 tampered. Other failures exit 1.
#[derive(Parser)]
#[command(name = "whn", version, about, verbatim_doc_comment)]
struct Cli {
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    /// Verify a file's provenance and print a report as JSON.
    Verify {
        path: PathBuf,
        #[command(flatten)]
        trust: TrustArgs,
    },
    /// Verify a web article: an HTML file against a detached `.c2pa` manifest.
    VerifyArticle {
        html: PathBuf,
        manifest: PathBuf,
        /// URL the page was served from, checked against the manifest's allowed URLs.
        #[arg(long)]
        url: Option<String>,
        #[command(flatten)]
        trust: TrustArgs,
    },
    /// Sign the text of one element of an HTML file, writing a detached `.c2pa` manifest.
    SignArticle {
        html: PathBuf,
        /// CSS selector of the article element; must match exactly one element.
        #[arg(long)]
        selector: String,
        /// CSS selector of a subtree to leave out (repeatable).
        #[arg(long)]
        exclude: Vec<String>,
        /// URL the manifest is valid for, or an `https://host/` prefix (repeatable).
        #[arg(long)]
        url: Vec<String>,
        /// Certificate chain, PEM.
        #[arg(long)]
        cert: PathBuf,
        /// Private key, PEM.
        #[arg(long)]
        key: PathBuf,
        /// C2PA signing algorithm.
        #[arg(long, default_value = "es256")]
        alg: String,
        #[arg(long, default_value = "article")]
        title: String,
        /// Where to write the manifest.
        #[arg(short, long)]
        output: PathBuf,
    },
}

fn main() -> ExitCode {
    match run() {
        Ok(code) => code,
        Err(err) => {
            eprintln!("error: {err:#}");
            ExitCode::from(1)
        }
    }
}

/// Trust policy. Without any of these, nothing is trusted and results stop at "signer not
/// recognised".
#[derive(clap::Args)]
struct TrustArgs {
    /// Also trust the official C2PA trust lists bundled with this build.
    #[arg(long = "trust-official")]
    official: bool,
    /// PEM bundle of certificate authorities to trust as signers (repeatable).
    #[arg(long = "trust")]
    trust: Vec<PathBuf>,
    /// PEM bundle of time-stamping authorities to trust (repeatable).
    #[arg(long = "trust-tsa")]
    tsa: Vec<PathBuf>,
    /// PEM certificate trusted directly as a signer, without a CA (repeatable).
    #[arg(long = "trust-cert")]
    cert: Vec<PathBuf>,
}

impl TrustArgs {
    fn load(&self) -> Result<TrustConfig> {
        let read_all = |paths: &[PathBuf]| {
            paths
                .iter()
                .map(|p| read_text(p))
                .collect::<Result<Vec<_>>>()
        };
        let mut config = if self.official {
            TrustConfig::official()
        } else {
            TrustConfig::default()
        };
        config.signers.extend(read_all(&self.trust)?);
        config.tsa.extend(read_all(&self.tsa)?);
        config.allowed.extend(read_all(&self.cert)?);
        Ok(config)
    }
}

fn read(path: &Path) -> Result<Vec<u8>> {
    std::fs::read(path).with_context(|| format!("reading {}", path.display()))
}

fn read_text(path: &Path) -> Result<String> {
    std::fs::read_to_string(path).with_context(|| format!("reading {}", path.display()))
}

fn exit_for(state: TrustState) -> ExitCode {
    ExitCode::from(match state {
        TrustState::VerifiedTrusted | TrustState::VerifiedUntrusted => 0,
        TrustState::Unsigned => 10,
        TrustState::Invalid => 11,
        TrustState::Tampered => 12,
    })
}

fn run() -> Result<ExitCode> {
    match Cli::parse().command {
        Command::Verify { path, trust } => {
            let bytes = read(&path)?;
            let Some(mime) = mime_for(&path) else {
                bail!("unsupported file type: {}", path.display());
            };
            let report = verify_with(&bytes, mime, &trust.load()?);
            println!("{}", serde_json::to_string_pretty(&report)?);
            Ok(exit_for(report.state))
        }
        Command::VerifyArticle {
            html,
            manifest,
            url,
            trust,
        } => {
            let report = verify_article_with(
                &read_text(&html)?,
                &read(&manifest)?,
                url.as_deref(),
                &trust.load()?,
            );
            println!("{}", serde_json::to_string_pretty(&report)?);
            Ok(exit_for(report.state))
        }
        Command::SignArticle {
            html,
            selector,
            exclude,
            url,
            cert,
            key,
            alg,
            title,
            output,
        } => {
            let mut spec = ArticleSpec::new(&selector);
            spec.exclude = exclude;
            spec.urls = url;
            let manifest = sign_article(
                &read_text(&html)?,
                &spec,
                &title,
                &read_text(&cert)?,
                &read_text(&key)?,
                &alg,
            )?;
            std::fs::write(&output, &manifest)
                .with_context(|| format!("writing {}", output.display()))?;
            eprintln!("wrote {} ({} bytes)", output.display(), manifest.len());
            Ok(ExitCode::SUCCESS)
        }
    }
}

fn mime_for(path: &Path) -> Option<&'static str> {
    let ext = path.extension()?.to_str()?.to_ascii_lowercase();
    Some(match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "tif" | "tiff" => "image/tiff",
        "avif" => "image/avif",
        "heic" => "image/heic",
        "mp4" => "video/mp4",
        "mov" => "video/quicktime",
        "wav" => "audio/wav",
        "mp3" => "audio/mpeg",
        "pdf" => "application/pdf",
        "txt" => "text/plain",
        "md" | "markdown" => "text/markdown",
        "yaml" | "yml" => "application/yaml",
        "toml" => "application/toml",
        "css" => "text/css",
        "js" | "mjs" => "text/javascript",
        "py" => "text/x-python",
        "sql" => "application/sql",
        "tex" => "application/x-tex",
        "vtt" => "text/vtt",
        "rss" => "application/rss+xml",
        "atom" => "application/atom+xml",
        _ => return None,
    })
}
