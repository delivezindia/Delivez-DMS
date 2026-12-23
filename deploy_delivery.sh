#!/bin/bash

# Variables
APP_NAME="ez-logistics-delivery"
IMAGE_NAME="ez-logistics-delivery:latest"
CONTAINER_NAME="ez_logistic_delivery_container"
APP_DIR=~/ez_logistic_delivery   # folder where this repo is cloned on the server
PORT=5004                         # inventory panel uses 5003

# Navigate to your application directory
cd $APP_DIR || exit

# The build needs the backend URL (VITE_DMS_API_URL) from .env
if [ ! -f .env ]; then
    echo "No .env in $APP_DIR. Copy .env.example to .env and set VITE_DMS_API_URL first."
    exit 1
fi

# Pull the latest code
git pull origin main  # Adjust 'main' to your branch name if needed

# Build the new Docker image (stop here if the build fails, so the running site stays up)
docker build -t $IMAGE_NAME . || { echo "Build failed. The old container is still running."; exit 1; }

# Stop and remove the old container
if [ $(docker ps -aq -f name=$CONTAINER_NAME) ]; then
    docker stop $CONTAINER_NAME
    docker rm $CONTAINER_NAME
    echo "Old container '$CONTAINER_NAME' has been removed."
fi

# Run the new container
docker run -d --name $CONTAINER_NAME --restart unless-stopped -p $PORT:3000 $IMAGE_NAME
echo "New container '$CONTAINER_NAME' is now live on port $PORT."

# Remove old images if they exist
OLD_IMAGES=$(docker images | grep $APP_NAME | awk '{print $3}' | grep -v $(docker images -q $IMAGE_NAME))

if [ ! -z "$OLD_IMAGES" ]; then
    docker rmi $OLD_IMAGES
    echo "Old images related to '$APP_NAME' have been removed."
fi
